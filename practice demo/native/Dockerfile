FROM judge0/judge0:1.13.1
COPY jars /usr/local/native/jars
COPY node_modules /usr/local/native/node_modules
USER root
RUN chmod +x /usr/local/native/node_modules/node-linux-x64/bin/node
USER judge0
