-- Faceonn Collaborative Whiteboard Schema (Migration 004)

CREATE TABLE IF NOT EXISTS whiteboards (
    id UUID PRIMARY KEY,
    title VARCHAR(255) NOT NULL DEFAULT 'Untitled Whiteboard',
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    workspace_id UUID,
    meeting_id UUID REFERENCES meetings(id) ON DELETE SET NULL,
    room_id VARCHAR(100),
    access_mode VARCHAR(30) NOT NULL DEFAULT 'private', -- 'private' | 'invited' | 'meeting' | 'link'
    default_role VARCHAR(20) NOT NULL DEFAULT 'viewer', -- 'editor' | 'commenter' | 'viewer'
    share_token VARCHAR(128) UNIQUE,
    template_id VARCHAR(64),
    object_count INT NOT NULL DEFAULT 0,
    last_edited_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_whiteboards_owner ON whiteboards(owner_id);
CREATE INDEX IF NOT EXISTS idx_whiteboards_meeting ON whiteboards(meeting_id);
CREATE INDEX IF NOT EXISTS idx_whiteboards_room_id ON whiteboards(room_id);
CREATE INDEX IF NOT EXISTS idx_whiteboards_updated_at ON whiteboards(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_whiteboards_deleted_at ON whiteboards(deleted_at);

CREATE TABLE IF NOT EXISTS whiteboard_memberships (
    id UUID PRIMARY KEY,
    whiteboard_id UUID NOT NULL REFERENCES whiteboards(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL DEFAULT 'viewer', -- 'owner' | 'editor' | 'commenter' | 'viewer'
    permissions JSONB DEFAULT '{}'::jsonb,
    invited_by UUID REFERENCES users(id) ON DELETE SET NULL,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (whiteboard_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_wb_memberships_board ON whiteboard_memberships(whiteboard_id);
CREATE INDEX IF NOT EXISTS idx_wb_memberships_user ON whiteboard_memberships(user_id);

CREATE TABLE IF NOT EXISTS whiteboard_documents (
    id UUID PRIMARY KEY,
    whiteboard_id UUID UNIQUE NOT NULL REFERENCES whiteboards(id) ON DELETE CASCADE,
    document_version BIGINT NOT NULL DEFAULT 1,
    serialized_document JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_wb_documents_board ON whiteboard_documents(whiteboard_id);

CREATE TABLE IF NOT EXISTS whiteboard_history (
    id UUID PRIMARY KEY,
    whiteboard_id UUID NOT NULL REFERENCES whiteboards(id) ON DELETE CASCADE,
    document_version BIGINT NOT NULL,
    operation JSONB NOT NULL,
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_wb_history_board_version ON whiteboard_history(whiteboard_id, document_version DESC);
CREATE INDEX IF NOT EXISTS idx_wb_history_created_at ON whiteboard_history(created_at DESC);

CREATE TABLE IF NOT EXISTS whiteboard_comments (
    id UUID PRIMARY KEY,
    whiteboard_id UUID NOT NULL REFERENCES whiteboards(id) ON DELETE CASCADE,
    object_id VARCHAR(128),
    parent_id UUID REFERENCES whiteboard_comments(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_name VARCHAR(120) NOT NULL DEFAULT 'User',
    body TEXT NOT NULL,
    x DOUBLE PRECISION NOT NULL DEFAULT 0,
    y DOUBLE PRECISION NOT NULL DEFAULT 0,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reactions JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_wb_comments_board ON whiteboard_comments(whiteboard_id);
CREATE INDEX IF NOT EXISTS idx_wb_comments_object ON whiteboard_comments(whiteboard_id, object_id);
