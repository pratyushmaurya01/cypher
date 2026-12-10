"""Repository analysis status used by the architecture map."""

from typing import Literal

from pydantic import BaseModel, Field


class InsightsStatusResponse(BaseModel):
    stage: Literal["pending", "running", "ready", "failed"]
    stages_done: list[str] = Field(default_factory=list)
    stage_running: str | None = None
    progress: float = 0.0
    generated_at: str | None = None
    failed_stage: str | None = None
