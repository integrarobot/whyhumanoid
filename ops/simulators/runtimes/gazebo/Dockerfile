FROM ubuntu:24.04

RUN apt-get update \
    && apt-get install --no-install-recommends -y ca-certificates curl \
    && curl -fsSL https://packages.osrfoundation.org/gazebo.gpg -o /usr/share/keyrings/pkgs-osrf-archive-keyring.gpg \
    && echo 'deb [signed-by=/usr/share/keyrings/pkgs-osrf-archive-keyring.gpg] https://packages.osrfoundation.org/gazebo/ubuntu-stable noble main' > /etc/apt/sources.list.d/gazebo-stable.list \
    && apt-get update \
    && apt-get install --no-install-recommends -y libgz-sim8-plugins python3-gz-sim8 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /lab
RUN apt-get update \
    && apt-get install --no-install-recommends -y libgz-physics7-dartsim \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 GZ_IP=127.0.0.1
ENTRYPOINT ["/usr/bin/python3", "gazebo/run.py"]
