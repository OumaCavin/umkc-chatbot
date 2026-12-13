# Container image for the UMKC Chatbot appointment pages.
#
# The image carries Apache Tomcat, the JSP pages, the compiled JDBC
# connection class and MySQL Connector/J 8.x. Build it from this folder:
#
#   docker build -t umkc-appointment .
#   docker run -p 8080:8080 -e DB_URL=jdbc:mysql://host:3306/chatbotdb umkc-appointment
#
# Author: Cavin Otieno <cavin.otieno012@gmail.com>

FROM tomcat:10-jre17

ENV DB_URL=jdbc:mysql://db:3306/chatbotdb \
    DB_USER=chatbot \
    DB_PASSWORD=chatbot \
    DB_DRIVER=com.mysql.cj.jdbc.Driver

# The exploded web application.
COPY WebContent/ /usr/local/tomcat/webapps/appointment/

# Connector/J 5.1.21 only reaches MySQL 5.x, so the modern driver replaces it.
RUN rm -f /usr/local/tomcat/webapps/appointment/WEB-INF/lib/mysql-connector-java-5.1.21.jar
ADD https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.4.0/mysql-connector-j-8.4.0.jar \
    /usr/local/tomcat/webapps/appointment/WEB-INF/lib/mysql-connector-j-8.4.0.jar

# The JDBC connection class has to be compiled for the container.
COPY src/ /tmp/src/
RUN javac -cp /usr/local/tomcat/webapps/appointment/WEB-INF/lib/mysql-connector-j-8.4.0.jar \
        -d /usr/local/tomcat/webapps/appointment/WEB-INF/classes \
        /tmp/src/com/pavan/chatbot/Utility/MySQLConnection.java \
 && rm -rf /tmp/src

EXPOSE 8080
CMD ["catalina.sh", "run"]
