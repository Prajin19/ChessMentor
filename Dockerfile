# Builds the whole app into one image. The backend serves the built frontend.
FROM node:24-slim AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk AS backend
WORKDIR /src
COPY backend/.mvn/ .mvn/
COPY backend/mvnw backend/pom.xml ./
RUN sh mvnw -q -B -ntp dependency:go-offline
COPY backend/src/ src/
COPY --from=frontend /src/dist/ src/main/resources/static/
# The tests need Docker, so they run before the image is built, not in here.
RUN sh mvnw -q -B -ntp package -DskipTests && mv target/*.jar app.jar

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --no-create-home chessmentor
COPY --from=backend /src/app.jar /tmp/
# Starts the app once without a database and remembers the classes it loads. Later starts
# read them from this file, which is much faster.
RUN java -Djarmode=tools -jar /tmp/app.jar extract --destination . \
  && rm /tmp/app.jar \
  && java -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh -jar app.jar \
    --spring.flyway.enabled=false \
    --spring.jpa.hibernate.ddl-auto=none \
    --spring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
    --spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect
USER chessmentor
ENV SPRING_PROFILES_ACTIVE=production
EXPOSE 8080
ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
