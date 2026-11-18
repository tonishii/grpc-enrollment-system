-- All accounts use password: "password123"
INSERT INTO users (id, email, password_hash, full_name, role) VALUES
  (1, 'john.doe@dlsu.edu.ph', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Dr. John Doe', 'faculty'),
  (2, 'jane.doe@dlsu.edu.ph', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Prof. Jane Doe', 'faculty'),
  (3, 'john_doe@dlsu.edu.ph', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'John Doe', 'student'),
  (4, 'jane_doe@dlsu.edu.ph', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'Jane Doe', 'student')
ON CONFLICT (email) DO NOTHING;

SELECT setval('users_id_seq', (SELECT COALESCE(MAX(id), 1) FROM users));

INSERT INTO courses (id, code, title, description, faculty_id, max_slots, enrolled_count, is_open) VALUES
  (1, 'STDISCM', 'Distributed Systems',          'Fault tolerance, gRPC, replication, and consensus algorithms.', 1, 30, 1,  TRUE),
  (2, 'STADVDB', 'Database Management Systems',  'Relational modeling, ACID properties, and query optimization.', 2, 25, 1, TRUE),
  (3, 'CSNETWK', 'Intro to Networks',            'OSI Architecture, routing, and socket programming.', 1, 20, 20, FALSE),
  (4, 'CCPROG3', 'Object-Oriented Programming',  'Java, OOP, and class diagrams.', 2, 40, 2, TRUE)
ON CONFLICT (code) DO NOTHING;

SELECT setval('courses_id_seq', (SELECT COALESCE(MAX(id), 1) FROM courses));

INSERT INTO enrollments (student_id, course_id) VALUES
  (3, 1),
  (4, 2)
ON CONFLICT (student_id, course_id) DO NOTHING;

INSERT INTO grades (student_id, course_id, grade, term, uploaded_by) VALUES
  (3, 4, '1.25', '2nd Sem 2025-2026', 2),
  (4, 4, '1.75', '2nd Sem 2025-2026', 2)
ON CONFLICT (student_id, course_id, term) DO NOTHING;