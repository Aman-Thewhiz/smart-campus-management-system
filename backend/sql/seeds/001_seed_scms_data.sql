USE smart_campus;

INSERT INTO departments (dept_name)
VALUES
  ('Computer Science'),
  ('Mechanical Engineering'),
  ('Business Administration');

INSERT INTO admins (name, email, password_hash)
VALUES
  ('Aditi Sharma', 'aditi.admin@scms.edu', '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('Rahul Verma', 'rahul.admin@scms.edu', '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie');

INSERT INTO faculty (name, email, department_id, password_hash)
VALUES
  ('Dr. Neha Iyer', 'neha.iyer@scms.edu', 1, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('Prof. Arjun Menon', 'arjun.menon@scms.edu', 2, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('Dr. Kavya Rao', 'kavya.rao@scms.edu', 3, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie');

INSERT INTO students (roll_number, name, email, phone, department_id, password_hash)
VALUES
  ('CS2026001', 'Aarav Mehta', 'aarav.mehta@scms.edu', '9990001001', 1, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('CS2026002', 'Riya Kapoor', 'riya.kapoor@scms.edu', '9990001002', 1, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('ME2026001', 'Kabir Saini', 'kabir.saini@scms.edu', '9990002001', 2, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('BA2026001', 'Ananya Das', 'ananya.das@scms.edu', '9990003001', 3, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie'),
  ('BA2026002', 'Vihaan Gupta', 'vihaan.gupta@scms.edu', '9990003002', 3, '$2b$10$tdP4YU1vNqtBw1u3GodoU.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie');

INSERT INTO courses (course_name, department_id, faculty_id, credits, schedule_info)
VALUES
  ('Data Structures', 1, 1, 4, 'Mon 09:00-10:30 | Room C-201'),
  ('Database Systems', 1, 1, 4, 'Wed 11:00-12:30 | Room C-105'),
  ('Thermodynamics', 2, 2, 3, 'Tue 10:00-11:30 | Room M-301'),
  ('Machine Design', 2, 2, 3, 'Thu 14:00-15:30 | Room M-207'),
  ('Marketing Fundamentals', 3, 3, 3, 'Mon 13:00-14:30 | Room B-101'),
  ('Financial Accounting', 3, 3, 3, 'Fri 10:00-11:30 | Room B-210');

INSERT INTO enrollments (student_id, course_id)
VALUES
  (1, 1),
  (1, 2),
  (2, 1),
  (2, 2),
  (3, 3),
  (3, 4),
  (4, 5),
  (4, 6),
  (5, 5),
  (5, 6);

INSERT INTO attendance (student_id, course_id, date, status)
VALUES
  (1, 1, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 DAY), 'present'),
  (1, 1, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 3 DAY), 'present'),
  (1, 1, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 DAY), 'late'),
  (1, 2, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 2 DAY), 'present'),
  (1, 2, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 4 DAY), 'absent'),

  (2, 1, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 DAY), 'present'),
  (2, 1, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 3 DAY), 'absent'),
  (2, 2, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 2 DAY), 'present'),
  (2, 2, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 4 DAY), 'present'),

  (3, 3, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 1 DAY), 'present'),
  (3, 3, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 6 DAY), 'late'),
  (3, 4, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 2 DAY), 'present'),
  (3, 4, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 8 DAY), 'absent'),

  (4, 5, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 2 DAY), 'present'),
  (4, 5, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 DAY), 'present'),
  (4, 6, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 3 DAY), 'late'),
  (4, 6, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 7 DAY), 'present'),

  (5, 5, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 2 DAY), 'absent'),
  (5, 5, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 9 DAY), 'present'),
  (5, 6, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 4 DAY), 'present'),
  (5, 6, DATE_ADD(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 10 DAY), 'present');

INSERT INTO notices (title, body, created_by, target_role)
VALUES
  (
    'Campus Orientation Week',
    'Orientation sessions for all first-year students begin next Monday at 10:00 AM in the main auditorium.',
    1,
    'all'
  ),
  (
    'Faculty Review Submission Deadline',
    'All faculty are requested to submit internal assessment review sheets before the 25th of this month.',
    2,
    'faculty'
  );

INSERT INTO hostels (student_id, room_number, building, check_in_date)
VALUES
  (1, 'A-101', 'A Block', DATE_SUB(CURDATE(), INTERVAL 20 DAY)),
  (4, 'B-204', 'B Block', DATE_SUB(CURDATE(), INTERVAL 12 DAY));

INSERT INTO library_borrows (student_id, book_title, borrow_date, due_date, return_date, status)
VALUES
  (1, 'Introduction to Algorithms', DATE_SUB(CURDATE(), INTERVAL 15 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY), NULL, 'overdue'),
  (2, 'Modern Database Management', DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 5 DAY), NULL, 'borrowed'),
  (4, 'Principles of Marketing', DATE_SUB(CURDATE(), INTERVAL 18 DAY), DATE_SUB(CURDATE(), INTERVAL 8 DAY), DATE_SUB(CURDATE(), INTERVAL 7 DAY), 'returned');

INSERT INTO transport_routes (route_name, departure_time, stop_list)
VALUES
  ('North Loop', '08:15:00', JSON_ARRAY('Main Gate', 'North Avenue', 'Science Block', 'Hostel A')),
  ('South Connector', '08:30:00', JSON_ARRAY('Main Gate', 'City Center', 'Business Block', 'Hostel B'));
