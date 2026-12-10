"""Store GitHub snapshot provenance and repository-scoped MCP credentials."""

from alembic import op
import sqlalchemy as sa


revision = "9d10da7f9e0a"
down_revision = "4581268a40e7"
branch_labels = None
depends_on = None


def upgrade():
    existing = sa.inspect(op.get_bind()).get_table_names()
    if "repository_source_origins" not in existing:
        op.create_table(
            "repository_source_origins",
            sa.Column("repository_id", sa.String(128), sa.ForeignKey("repository_metadata.repository_id", ondelete="CASCADE"), primary_key=True),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("slug", sa.String(200), nullable=False),
            sa.Column("commit_sha", sa.String(40), nullable=False),
        )
    if "repository_mcp_grants" not in existing:
        op.create_table(
            "repository_mcp_grants",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("repository_id", sa.String(128), sa.ForeignKey("repository_metadata.repository_id", ondelete="CASCADE"), nullable=False),
            sa.Column("owner_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_digest", sa.String(64), nullable=False, unique=True),
            sa.Column("name", sa.String(80), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_repository_mcp_grants_repository_id", "repository_mcp_grants", ["repository_id"])


def downgrade():
    op.drop_table("repository_mcp_grants")
    op.drop_table("repository_source_origins")
