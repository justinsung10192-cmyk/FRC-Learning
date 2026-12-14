# FRC 模擬伺服器映像：多階段 build
#   階段 1 用 Temurin JDK 21 編譯 harness/ -> harness.jar
#   階段 2 Node 22（跑 HTTP 服務，零依賴）+ Temurin JRE 21（跑 harness），非 root
# 注意：學員程式會在這個容器內編譯執行，隔離與資源上限見 docker-compose.yml 與 README。

FROM eclipse-temurin:21-jdk AS harness-build
WORKDIR /build
COPY . /build/
RUN sh build-harness.sh

FROM node:22-bookworm-slim AS runtime
# 從 Temurin JRE 映像複製 JRE（不需完整 JDK；harness 內部編譯學員程式用 javax.tools，需 JDK 的 compiler 模組）
COPY --from=eclipse-temurin:21-jdk /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk \
    PATH=/opt/java/openjdk/bin:$PATH \
    NODE_ENV=production \
    PORT=8080 \
    HARNESS_JAR=/app/harness.jar \
    HOME=/tmp

RUN groupadd -g 10001 sim && useradd -u 10001 -g sim -s /usr/sbin/nologin sim
WORKDIR /app
COPY src/ /app/src/
COPY --from=harness-build /out/harness.jar /app/harness.jar
RUN chown -R sim:sim /app

USER sim
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.mjs"]
