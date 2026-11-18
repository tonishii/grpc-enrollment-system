import { pgTable, serial, varchar, text, integer, boolean, timestamp, unique, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// 1. Users Table
export const users = pgTable('users', {
    id: serial('id').primaryKey(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    fullName: varchar('full_name', { length: 255 }).notNull(),
    role: varchar('role', { length: 20 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    check('role_check', sql`${table.role} IN ('student', 'faculty')`),
  ]
);

// 2. Courses Table
export const courses = pgTable('courses', {
    id: serial('id').primaryKey(),
    code: varchar('code', { length: 20 }).notNull().unique(),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    facultyId: integer('faculty_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    maxSlots: integer('max_slots').notNull().default(30),
    enrolledCount: integer('enrolled_count').notNull().default(0),
    isOpen: boolean('is_open').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index('idx_courses_faculty').on(table.facultyId),
    check('max_slots_check', sql`${table.maxSlots} >= 0`),
    check('enrolled_count_check', sql`${table.enrolledCount} >= 0`),
    check('check_capacity', sql`${table.enrolledCount} <= ${table.maxSlots}`),
  ]
);

// 3. Enrollments Table
export const enrollments = pgTable('enrollments', {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    unique('unique_student_course').on(table.studentId, table.courseId),
    index('idx_enrollments_student').on(table.studentId),
    index('idx_enrollments_course').on(table.courseId),
  ]
);

// 4. Grades Table
export const grades = pgTable('grades', {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    grade: varchar('grade', { length: 5 }).notNull(),
    term: varchar('term', { length: 50 }).notNull().default('1st Sem 2026-2027'),
    uploadedBy: integer('uploaded_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    unique('unique_student_course_term').on(
      table.studentId,
      table.courseId,
      table.term
    ),
    index('idx_grades_student').on(table.studentId),
  ]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Course = typeof courses.$inferSelect;
export type Enrollment = typeof enrollments.$inferSelect;
export type Grade = typeof grades.$inferSelect;