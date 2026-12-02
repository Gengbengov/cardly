-- AlterTable
ALTER TABLE "classes" ADD COLUMN     "owner_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "shared" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "user_id" TEXT;

-- CreateTable
CREATE TABLE "class_members" (
    "class_db_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "local_client_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_members_pkey" PRIMARY KEY ("class_db_id","user_id")
);

-- CreateIndex
CREATE INDEX "class_members_user_id_idx" ON "class_members"("user_id");

-- CreateIndex
CREATE INDEX "classes_code_idx" ON "classes"("code");

-- AddForeignKey
ALTER TABLE "class_members" ADD CONSTRAINT "class_members_class_db_id_fkey" FOREIGN KEY ("class_db_id") REFERENCES "classes"("dbId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_members" ADD CONSTRAINT "class_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
