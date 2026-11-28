from fastapi import APIRouter

from app.api.v1 import auth_shops, ledger_routes, operations, payments, voice_ai

api_router = APIRouter()
api_router.include_router(auth_shops.router)
api_router.include_router(ledger_routes.router)
api_router.include_router(voice_ai.router)
api_router.include_router(operations.router)
api_router.include_router(payments.router)
