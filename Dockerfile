FROM eclipse-temurin:17-jdk-alpine AS build
WORKDIR /app

COPY backend/src backend/src
RUN mkdir -p backend/out \
 && find backend/src -name "*.java" > sources.txt \
 && javac --release 17 -encoding UTF-8 -d backend/out @sources.txt \
 && rm sources.txt

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

ENV SMARTMED_HOST=0.0.0.0
ENV SMARTMED_PORT=8080

COPY --from=build /app/backend/out /app/backend/out
COPY frontend /app/frontend
RUN mkdir -p /app/data

EXPOSE 8080
CMD ["java", "-cp", "/app/backend/out", "com.smartmed.Main"]
