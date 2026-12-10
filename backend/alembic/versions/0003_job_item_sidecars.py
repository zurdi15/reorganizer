"""Añade job_items.sidecars (acompañantes de un vídeo, el .LRF, que se descartan con él).

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ADD COLUMN simple y nullable: los items viejos quedan sin acompañantes
    op.add_column("job_items", sa.Column("sidecars", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("job_items") as batch_op:
        batch_op.drop_column("sidecars")
