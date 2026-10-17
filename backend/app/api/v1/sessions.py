"""Session management, participant join, and activity endpoints for API v1."""

from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.auth.dependencies import Actor, UserContext, get_current_user, require_role
from app.schemas.sessions import (
    ActivityRequest,
    ControlledTargetRequest,
    CreateSessionRequest,
    JoinSessionRequest,
    ParticipantModel,
    ParticipantPublic,
    SessionModel,
)

router = APIRouter(tags=["Sessions"])


@router.post("/sessions", response_model=SessionModel, summary="Create a new classroom session")
async def create_session(
    request: Request,
    body: CreateSessionRequest | None = None,
    actor: Actor = Depends(require_role("operator", "admin")),
) -> dict[str, Any]:
    sessions = request.app.state.sessions
    session = await sessions.create_session_async()
    ws_mgr = getattr(request.app.state, "ws_manager", None)
    if ws_mgr:
        ws_mgr.broadcast(event_type="session.created", channel="public", data=session)
    return session


@router.get("/sessions/current", summary="Get the currently active session")
async def get_current_session(request: Request) -> dict[str, Any]:
    sessions = request.app.state.sessions
    detection_engine = request.app.state.detection_engine
    academic = request.app.state.academic
    pipeline = request.app.state.feature_pipeline
    event_store = request.app.state.event_store

    session = sessions.get_current_session()
    participants = sessions.get_public_participants()
    det_status = detection_engine.get_status()
    telemetry_snap = pipeline.compute_network_snapshot()
    recent_events = event_store.list_recent_events(limit=25)

    from app.limits import get_active_limits
    limits = get_active_limits()
    run_manager = getattr(request.app.state, "run_manager", None)
    active_runs_count = len([r for r in run_manager.list_runs() if r.get("status") == "RUNNING"]) if run_manager else 0

    user_id = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        try:
            from app.auth.security import decode_access_token
            claims = decode_access_token(auth_header[7:].strip())
            user_id = claims.get("identity_id") or claims.get("sub")
        except Exception:
            pass

    runs_used = 0
    if user_id and run_manager:
        runs_used = len([
            r for r in run_manager.list_runs()
            if r.get("participant_identity_id") == user_id or r.get("attacker_identity") == user_id
        ])

    authorization_obj = limits.to_authorization_dict(
        runs_used_by_you=runs_used,
        active_runs=active_runs_count,
    )

    return {
        "session": session,
        "participants": participants,
        "authorization": authorization_obj,
        "threat_level": det_status["threat_level"],
        "active_detections": det_status["active_detections"],
        "baseline_stats": det_status["baseline_stats"],
        "model": academic.get_status(),
        "telemetry": telemetry_snap,
        "recent_activity": recent_events,
    }


@router.post("/sessions/join", response_model=ParticipantModel, summary="Join a session as a classroom participant")
async def join_session(request: Request, body: JoinSessionRequest) -> dict[str, Any]:
    sessions = request.app.state.sessions
    traffic_logger = request.app.state.traffic_logger
    ws_mgr = getattr(request.app.state, "ws_manager", None)

    try:
        participant = await sessions.join_participant_async(body.join_code, body.alias)
        public_p = sessions.to_public_participant(participant)
        traffic_logger.log(
            identity_id=participant["device_id"],
            method="POST",
            path="/session/join",
            status_code=200,
            request_size_bytes=128,
            response_size_bytes=512,
            latency_ms=12.0,
            user_agent="SentinelFlow-ParticipantApp/3.0",
        )
        if ws_mgr:
            ws_mgr.broadcast(
                event_type="participant.joined",
                channel="public",
                data={
                    "participant": public_p,
                    "session": sessions.get_current_session(),
                },
            )
        return participant
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/sessions/participants", summary="List all active participants in current session")
async def get_participants(
    request: Request,
    user: UserContext = Depends(get_current_user),
) -> dict[str, Any]:
    if not user.authenticated or user.role == "anonymous":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to view participant list.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    sessions = request.app.state.sessions
    if user.role in ("operator", "analyst", "admin"):
        return {"participants": sessions.get_public_participants()}
    own = sessions.get_participant(user.identity_id)
    return {"participants": [sessions.to_public_participant(own)] if own else []}


@router.post("/sessions/controlled-target", summary="Designate or clear controlled target device")
async def set_controlled_target(
    request: Request,
    body: ControlledTargetRequest,
    actor: Actor = Depends(require_role("operator", "admin")),
) -> dict[str, Any]:
    sessions = request.app.state.sessions
    sessions.set_controlled_target(body.device_id)
    session = sessions.get_current_session()
    ws_mgr = getattr(request.app.state, "ws_manager", None)
    if ws_mgr:
        ws_mgr.broadcast(event_type="session.phase_changed", channel="public", data=session)
    return {"status": "ok", "controlled_target": body.device_id}


@router.post("/activity", summary="Ingest participant synthetic web application activity")
async def record_activity(
    request: Request,
    body: ActivityRequest,
    actor: Actor = Depends(require_role("participant", "operator", "admin")),
) -> dict[str, Any]:
    traffic_logger = request.app.state.traffic_logger
    target_url = getattr(request.app.state, "default_target_url", "http://127.0.0.1:8000/lab-target")
    device_id = actor.identity_id if actor.role == "participant" else (body.device_id or actor.identity_id)

    path_map = {
        "fetch_status": "/api/status",
        "query_records": "/api/data/records",
        "view_profile": "/api/user/profile",
        "update_settings": "/api/settings",
        "auth_login": "/api/auth/login",
    }
    path = path_map.get(body.action, f"/api/{body.action}")
    status_code = 401 if body.action == "auth_login" and body.is_burst else 200

    traffic_logger.log(
        identity_id=body.device_id,
        method="POST" if body.action.startswith("update") else "GET",
        path=path,
        status_code=status_code,
        request_size_bytes=body.bytes_in,
        response_size_bytes=body.bytes_out,
        latency_ms=8.5 if not body.is_burst else 2.1,
        target_origin=target_url,
        user_agent="SentinelFlow-ParticipantApp/3.0",
    )
    return {"status": "ok", "device_id": body.device_id, "action": body.action}


@router.get("/history", summary="List historical classroom demonstration sessions")
async def get_history(request: Request) -> dict[str, Any]:
    return {"history": request.app.state.sessions.get_history()}
