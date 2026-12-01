"""Identities, explicit care teams and private clinical records."""
from alembic import op
import sqlalchemy as sa

revision = "ee230105af11"
down_revision = "ed694fa352c1"
branch_labels = depends_on = None


def fk(name,table,**kwargs):
    return sa.Column(name,sa.Integer,sa.ForeignKey(table+".id"),**kwargs)


def stamp(name):
    return sa.Column(name,sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now())


def upgrade():
    op.drop_constraint("ck_users_role_valid","users",type_="check")
    op.create_check_constraint("ck_users_role_valid","users","role IN ('admin','secretary','professional','patient')")
    op.create_table("clinic_identities",fk("user_id","users",primary_key=True),
        fk("patient_id","patients",unique=True),fk("professional_id","professionals",unique=True))
    op.create_table("care_team",fk("patient_id","patients",primary_key=True),
        fk("professional_id","professionals",primary_key=True),fk("granted_by","users",nullable=False),stamp("granted_at"))
    op.create_table("clinical_entries",sa.Column("id",sa.Integer,primary_key=True),
        fk("patient_id","patients",nullable=False,index=True),fk("author_id","professionals",nullable=False),
        sa.Column("body",sa.Text,nullable=False),stamp("created_at"))
    op.create_table("clinical_files",sa.Column("id",sa.Integer,primary_key=True),
        fk("patient_id","patients",nullable=False,index=True),fk("author_id","professionals",nullable=False),
        sa.Column("title",sa.String(120),nullable=False),sa.Column("mime",sa.String(32),nullable=False),
        sa.Column("shared",sa.Boolean,nullable=False),sa.Column("data",sa.LargeBinary,nullable=False),stamp("created_at"))


def downgrade():
    op.drop_constraint("ck_users_role_valid","users",type_="check")
    op.create_check_constraint("ck_users_role_valid","users","role IN ('admin','secretary','professional')")
    for table in ("clinical_files","clinical_entries","care_team","clinic_identities"):
        op.drop_table(table)
