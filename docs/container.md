# Container

Runs VibeLife permanently on a server, NAS or Raspberry Pi in your local network (amd64 and arm64).

> [!IMPORTANT]
> VibeLife should only run in a local network (at home, at the club). Do not make it reachable from the internet: no port forwarding, no reverse proxy, no public server. It has no HTTPS, and players join without an account.

## Start

```bash
mkdir vibelife && cd vibelife
curl -O https://raw.githubusercontent.com/braeubjoern/VibeLife/main/deploy/docker-compose.yml
echo "ADMIN_PIN=your-pin" > .env
docker compose up -d
```

`deploy/docker-compose.yml` only pulls the published image (no build) and runs it hardened
(read-only file system, no extra capabilities). `compose.yaml` in the repository root builds the
image itself if it cannot be pulled.

Then open `http://<server address>:3000/admin`. From a clone of the repository, `docker compose up -d`
builds the image itself if none is published.

Without compose:

```bash
docker run -d --name vibelife --restart unless-stopped -p 3000:3000 \
  -e ADMIN_PIN=your-pin -v vibelife-data:/data ghcr.io/braeubjoern/vibelife:latest
```

## Settings

| Variable | Note |
|----------|------|
| `ADMIN_PIN` | **Required.** In a container the PIN cannot be set in the console (only "on the server itself" is allowed, and the container sees every browser as remote). `compose.yaml` refuses to start without it. |
| `PUBLIC_URL` | Address in QR codes and links, e.g. `http://192.168.1.20:3000`. Without it the address the console was opened with is used, so open the console via the server address, not `localhost`. |
| `ALLOWED_HOSTS` | More names the server may be reached by, see [setup.md](setup.md#security). Only for names outside the local network endings (IP addresses, `.local`, `.lan`, `.fritz.box` … work without it). |
| `PORT` | Port inside the container (default `3000`); change the published port in `ports:` instead. |
| `GAMEMODES_DIR` | Own game modes: mount a folder (e.g. `./gamemodes:/gamemodes:ro`) and set `GAMEMODES_DIR=/gamemodes`. Without it the modes in the image are used. See [setup.md](setup.md#game-modes). |
| `MDNS_NAME` | Local name `http://<name>.local:3000` (see [setup.md](setup.md#local-name-vibelifelocal)). Off in a container by default (`0` in the Dockerfile): it only works with host networking, see below. A name set in the console wins. |

The image contains only the dependency files the server uses (see development.md). Game state and
PIN data are stored in the volume at `/data`. The container runs as user `node`
(uid 1000), saves the state immediately on `docker stop` and offers a health check at `/healthz`.

## Local name (`vibelife.local`)

mDNS does not leave Docker's default bridge network. For `http://vibelife.local:3000` the container
needs the host's network (Linux only; not with Docker Desktop on macOS/Windows):

```yaml
services:
  vibelife:
    network_mode: host      # instead of ports:
    environment:
      MDNS_NAME: vibelife
```

The name can be set in three places:

- in the console under *System settings → Network name* (wins, kept in `/data`),
- at run time: `MDNS_NAME: vibelife` in compose or `docker run -e MDNS_NAME=vibelife`,
- when building your own image: `docker build --build-arg MDNS_NAME=vibelife .` (the `Dockerfile`
  sets `MDNS_NAME=0`).

If the server itself runs Avahi (most Linux distributions, many NAS), the simpler way is to let Avahi
publish the name instead: `avahi-publish -a -R vibelife.local <server IP>`, or name the server itself
`vibelife` (then it is `vibelife.local` already).

## Update and backup

```bash
docker compose pull && docker compose up -d        # update
docker compose cp vibelife:/data/state.json .     # backup the game state
docker compose logs -f                            # action log live (also in /data/logs)
```

After an update or restart the console offers to continue the saved session.

## Publishing the image

**Actions → Container image → Run workflow** builds `ghcr.io/<owner>/vibelife:<version>` (and
`:latest`) for amd64 and arm64. New packages on GitHub are private: set the package to public under
**Packages → vibelife → Package settings** so servers can pull it without logging in.
