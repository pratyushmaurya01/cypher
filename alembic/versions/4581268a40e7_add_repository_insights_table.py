"""add repository_insights table

Revision ID: 4581268a40e7
Revises: ffe48db63c68
Create Date: 2026-12-08 15:00:24.472372

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '4581268a40e7'
down_revision: Union[str, Sequence[str], None] = 'ffe48db63c68'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "repository_insights",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("repository_id", sa.String(length=128), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("stage_status", sa.JSON(), nullable=True),
        sa.Column("db_detection", sa.JSON(), nullable=True),
        sa.Column("access_matrix", sa.JSON(), nullable=True),
        sa.Column("overview", sa.JSON(), nullable=True),
        sa.Column("tour", sa.JSON(), nullable=True),
        sa.Column("summaries", sa.JSON(), nullable=True),
        sa.Column("content_hashes", sa.JSON(), nullable=True),
        sa.Column("generated_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["repository_id"],
            ["repository_metadata.repository_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_repository_insights_id"), "repository_insights", ["id"], unique=False)
    op.create_index(
        op.f("ix_repository_insights_repository_id"),
        "repository_insights",
        ["repository_id"],
        unique=True,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_repository_insights_repository_id"), table_name="repository_insights")
    op.drop_index(op.f("ix_repository_insights_id"), table_name="repository_insights")
    op.drop_table("repository_insights")
