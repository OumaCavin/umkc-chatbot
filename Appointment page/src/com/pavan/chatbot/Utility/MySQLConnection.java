package com.pavan.chatbot.Utility;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * Creates the JDBC connection that the appointment pages use to read the
 * doctor and faculty tables.
 *
 * <p>The connection settings are resolved from the environment so that no
 * credentials have to be stored in source control. Every setting can be
 * supplied either as a system property (for example {@code -DDB_USER=chatbot}
 * on the Tomcat command line) or as an environment variable:</p>
 *
 * <ul>
 *   <li>{@code DB_URL} - JDBC URL, defaults to
 *       {@code jdbc:mysql://localhost:8090/chatbotdb}</li>
 *   <li>{@code DB_USER} - database account, defaults to {@code root}</li>
 *   <li>{@code DB_PASSWORD} - database password, empty by default</li>
 *   <li>{@code DB_DRIVER} - driver class, defaults to
 *       {@code com.mysql.jdbc.Driver}</li>
 * </ul>
 *
 * <p>The driver bundled with the project is MySQL Connector/J 5.1.21, which
 * only talks to MySQL 5.x. Use {@code com.mysql.cj.jdbc.Driver} together with
 * a Connector/J 8.x jar when the database runs MySQL 8.x or MariaDB 10.x.</p>
 */
public class MySQLConnection {

    private static final String DEFAULT_URL = "jdbc:mysql://localhost:8090/chatbotdb";
    private static final String DEFAULT_USER = "root";
    private static final String DEFAULT_PASSWORD = "";
    private static final String DEFAULT_DRIVER = "com.mysql.jdbc.Driver";

    static {
        try {
            Class.forName(setting("DB_DRIVER", DEFAULT_DRIVER));
        } catch (ClassNotFoundException e) {
            e.printStackTrace();
        }
    }

    /**
     * Resolves a setting from a system property first and from an environment
     * variable second.
     *
     * @param name     name of the setting
     * @param fallback value used when the setting is not provided
     * @return the resolved value, never {@code null}
     */
    private static String setting(String name, String fallback) {
        String value = System.getProperty(name);
        if (value == null || value.trim().isEmpty()) {
            value = System.getenv(name);
        }
        if (value == null || value.trim().isEmpty()) {
            return fallback;
        }
        return value.trim();
    }

    /**
     * Opens a connection to the chatbot database.
     *
     * @return an open JDBC connection
     * @throws SQLException when the database cannot be reached
     */
    public static Connection getConnection() throws SQLException {
        return DriverManager.getConnection(
                setting("DB_URL", DEFAULT_URL),
                setting("DB_USER", DEFAULT_USER),
                setting("DB_PASSWORD", DEFAULT_PASSWORD));
    }
}
