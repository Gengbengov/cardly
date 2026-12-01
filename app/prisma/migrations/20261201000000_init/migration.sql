-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "sets" (
    "dbId" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "lang" TEXT NOT NULL DEFAULT 'English',
    "level" TEXT NOT NULL DEFAULT '',
    "topic" TEXT NOT NULL DEFAULT 'Other',
    "author" TEXT NOT NULL DEFAULT 'You',
    "owned" BOOLEAN NOT NULL DEFAULT false,
    "star" BOOLEAN NOT NULL DEFAULT false,
    "diagram" JSONB,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sets_pkey" PRIMARY KEY ("dbId")
);

-- CreateTable
CREATE TABLE "terms" (
    "dbId" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "term" TEXT NOT NULL DEFAULT '',
    "definition" TEXT NOT NULL DEFAULT '',
    "example" TEXT NOT NULL DEFAULT '',
    "image" TEXT NOT NULL DEFAULT '',
    "audio" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "star" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "terms_pkey" PRIMARY KEY ("dbId")
);

-- CreateTable
CREATE TABLE "progress" (
    "id" TEXT NOT NULL,
    "term_db_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "wrong" INTEGER NOT NULL DEFAULT 0,
    "known" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folders" (
    "dbId" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "folders_pkey" PRIMARY KEY ("dbId")
);

-- CreateTable
CREATE TABLE "folder_sets" (
    "folder_db_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "folder_sets_pkey" PRIMARY KEY ("folder_db_id","set_db_id")
);

-- CreateTable
CREATE TABLE "classes" (
    "dbId" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "code" TEXT NOT NULL DEFAULT '',
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("dbId")
);

-- CreateTable
CREATE TABLE "class_sets" (
    "class_db_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "class_sets_pkey" PRIMARY KEY ("class_db_id","set_db_id")
);

-- CreateTable
CREATE TABLE "students" (
    "dbId" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "class_db_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "students_pkey" PRIMARY KEY ("dbId")
);

-- CreateTable
CREATE TABLE "student_statuses" (
    "student_db_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "student_statuses_pkey" PRIMARY KEY ("student_db_id","set_db_id")
);

-- CreateTable
CREATE TABLE "recents" (
    "user_id" TEXT NOT NULL,
    "set_db_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "recents_pkey" PRIMARY KEY ("user_id","set_db_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "sets_user_id_position_idx" ON "sets"("user_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "sets_user_id_client_id_key" ON "sets"("user_id", "client_id");

-- CreateIndex
CREATE INDEX "terms_set_db_id_position_idx" ON "terms"("set_db_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "terms_set_db_id_client_id_key" ON "terms"("set_db_id", "client_id");

-- CreateIndex
CREATE UNIQUE INDEX "progress_term_db_id_key" ON "progress"("term_db_id");

-- CreateIndex
CREATE INDEX "progress_set_db_id_idx" ON "progress"("set_db_id");

-- CreateIndex
CREATE INDEX "folders_user_id_position_idx" ON "folders"("user_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "folders_user_id_client_id_key" ON "folders"("user_id", "client_id");

-- CreateIndex
CREATE INDEX "classes_user_id_position_idx" ON "classes"("user_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "classes_user_id_client_id_key" ON "classes"("user_id", "client_id");

-- CreateIndex
CREATE INDEX "students_class_db_id_position_idx" ON "students"("class_db_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "students_class_db_id_client_id_key" ON "students"("class_db_id", "client_id");

-- CreateIndex
CREATE INDEX "recents_user_id_position_idx" ON "recents"("user_id", "position");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sets" ADD CONSTRAINT "sets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "terms" ADD CONSTRAINT "terms_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress" ADD CONSTRAINT "progress_term_db_id_fkey" FOREIGN KEY ("term_db_id") REFERENCES "terms"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress" ADD CONSTRAINT "progress_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folders" ADD CONSTRAINT "folders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_sets" ADD CONSTRAINT "folder_sets_folder_db_id_fkey" FOREIGN KEY ("folder_db_id") REFERENCES "folders"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folder_sets" ADD CONSTRAINT "folder_sets_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_sets" ADD CONSTRAINT "class_sets_class_db_id_fkey" FOREIGN KEY ("class_db_id") REFERENCES "classes"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_sets" ADD CONSTRAINT "class_sets_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_class_db_id_fkey" FOREIGN KEY ("class_db_id") REFERENCES "classes"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_statuses" ADD CONSTRAINT "student_statuses_student_db_id_fkey" FOREIGN KEY ("student_db_id") REFERENCES "students"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_statuses" ADD CONSTRAINT "student_statuses_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recents" ADD CONSTRAINT "recents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recents" ADD CONSTRAINT "recents_set_db_id_fkey" FOREIGN KEY ("set_db_id") REFERENCES "sets"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

