-- Schema for the UMKC Chatbot appointment subsystem.
-- Author: Cavin Otieno <cavin.otieno012@gmail.com>
--
-- The application connects with the JDBC URL configured in
-- com.pavan.chatbot.Utility.MySQLConnection (override with the
-- DB_URL, DB_USER and DB_PASSWORD environment variables).
--
-- Both tables are read directly by the JSP pages in ../WebContent:
--   appointment.jsp -> doctor_table    (doctor_name, degree, specialization, fee)
--   DrLee.jsp       -> appointment_table ("professor name", designation, location)
--   DrBeard.jsp     -> appointment_table
--   DrHarn.jsp      -> appointment_table
--   DrMitchell.jsp  -> appointment_table

CREATE DATABASE IF NOT EXISTS chatbotdb
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE chatbotdb;

-- Application account used by the container stack and by a local install.
-- Change the password before using this anywhere else.
CREATE USER IF NOT EXISTS 'chatbot'@'%' IDENTIFIED BY 'chatbot';
GRANT ALL PRIVILEGES ON chatbotdb.* TO 'chatbot'@'%';
FLUSH PRIVILEGES;

-- Doctors whose advice is served by the chatbot.
CREATE TABLE IF NOT EXISTS doctor_table (
  id            INT           NOT NULL,
  doctor_name   VARCHAR(120)  NOT NULL,
  degree        VARCHAR(120)  NOT NULL,
  specialization VARCHAR(160) NOT NULL,
  fee           INT           NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- Faculty members that patients can book an appointment slot with.
-- The column name contains a space and therefore needs backticks.
CREATE TABLE IF NOT EXISTS appointment_table (
  id             INT          NOT NULL,
  `professor name` VARCHAR(120) NOT NULL,
  designation    VARCHAR(120) NOT NULL,
  location       VARCHAR(160) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- Seed rows matching the row ids hardcoded in the JSP pages.
-- Replace the descriptive values with the real faculty data.
INSERT INTO doctor_table (id, doctor_name, degree, specialization, fee) VALUES
  (1, 'Dr Beard',   'MD',        'Cardiology',          120),
  (2, 'Dr Harn',    'MD',        'General Surgery',     110),
  (3, 'Dr Lee',     'MD, PhD',   'Orthopaedic Surgery', 130),
  (4, 'Dr Mitchell','DMD, DDS',  'Dentistry',            95)
ON DUPLICATE KEY UPDATE
  doctor_name   = VALUES(doctor_name),
  degree        = VALUES(degree),
  specialization= VALUES(specialization),
  fee           = VALUES(fee);

INSERT INTO appointment_table (id, `professor name`, designation, location) VALUES
  (1, 'Dr Lee',     'Professor',  'UMKC Health Sciences'),
  (2, 'Dr Beard',   'Professor',  'UMKC Health Sciences'),
  (3, 'Dr Harn',    'Professor',  'UMKC Health Sciences'),
  (4, 'Dr Mitchell','Professor',  'UMKC School of Dentistry')
ON DUPLICATE KEY UPDATE
  `professor name` = VALUES(`professor name`),
  designation      = VALUES(designation),
  location         = VALUES(location);
