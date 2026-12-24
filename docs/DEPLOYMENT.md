# Deployment

The web app is a set of static files and works on its own. The backend is optional and adds the tools
that a browser cannot do well.

| Setup | Web app | Backend | Tools |
|---|---|---|---|
| Browser only | GitHub Pages or Render static site | none | All that run in the browser |
| With server | GitHub Pages or Render static site | Render free web service | All |

`render.yaml` describes both services. It has no paid resource, and automatic deployments and previews
are off, so each deployment is started by hand.

## Variables

| Service | Variable | Value |
|---|---|---|
| Web app, at build time | `VITE_API_ORIGIN` | Address of the backend: `https://`, no path, no slash at the end. Empty for browser tools only |
| Backend | `PDF_TOOLS_ALLOWED_ORIGINS` | Address of the web app in the same form. Separate several with commas |
| Backend | `PDF_TOOLS_TRUSTED_PROXY_HOPS` | Number of proxies in front of the backend. `render.yaml` starts with `1`, which must be measured before the address is made public (step 7 below) |

Render sets `PORT`. All other settings have defaults that fit the free plan; they are listed in
[backend/README.md](../backend/README.md#settings). None of the values is a secret.

`VITE_API_ORIGIN` becomes part of the built files and of the Content Security Policy. After changing it,
build the web app again.

## First deployment on Render

1. Do not add a payment method to the workspace. Render then suspends services that use up a quota
   instead of charging for them.
2. In the Render dashboard, choose **New > Blueprint** and select the repository.
3. Compare the addresses of both services with `VITE_API_ORIGIN` and `PDF_TOOLS_ALLOWED_ORIGINS` in
   `render.yaml`. Render adds an ending to a name that is taken, so a new workspace gets other addresses.
   Correct the file, push it and deploy both services again. **Never guess the address of the backend:**
   it can belong to somebody else, who would then receive the files of the users.
4. Open `https://<backend>/health`. It answers `{"status":"ok"}` with the version.
5. Open `https://<backend>/v1/capabilities`. Every tool must have `"available": true`. Tools that are
   not available need seccomp filters, which the platform then does not allow.
6. Open the web app and run **Sửa tệp lỗi** and **Word sang PDF** with files that are not confidential.
7. **Before you make the address public**, measure the number of proxies. The value `1` in `render.yaml`
   is only a first guess. If it is wrong, all visitors count as one client and share 5 jobs in
   10 minutes, 40 MiB of results a day and one upload at a time, or clients can forge their address and
   avoid these limits.
   - Send six files within ten minutes. The sixth must be refused.
   - Repeat step 6 from another network, such as a phone without Wi-Fi. If it is refused too, all
     visitors share one limit: raise `PDF_TOOLS_TRUSTED_PROXY_HOPS` by one and test again.
   - While the first network is still refused, send a request with a forged address:

     ```sh
     curl -i -H 'X-Forwarded-For: 192.0.2.1' -F 'file=@a.pdf' https://<backend>/v1/jobs/repair
     ```

     The answer must still be `429`. If it is `202`, the number is too high.
   - Write the number that passed into `render.yaml`, so that later deployments keep it.
8. Convert a long file with each tool you care about. The limits in [API.md](API.md#tools) were measured
   on another processor with the same share of time, not on Render.
9. Leave the backend alone for 15 minutes and run a tool again. The app shows that the server is
   starting and sends the file once it is ready.

For a later version, start a deployment of each service by hand. Deploy the backend first when both
changed.

## What the free plan means

| Limit | Effect |
|---|---|
| The service stops after 15 minutes without requests and needs about a minute to start | The app wakes it when a user picks a file for a server tool, and shows the wait. Do not keep it awake with a scheduled request: that uses nearly all free hours |
| 750 hours a month for all free services of the workspace | Enough for one service that sleeps between uses |
| 5 GB of outgoing traffic a month, shared by the web app and the backend | The backend sends at most 100 MiB of results a day, and 40 MiB to one address. That is about 3.3 GB a month; the rest is for the web app |
| 500 build minutes a month | Building the image takes several minutes. This is one reason why automatic deployments are off |
| 0.1 CPU and 512 MB of memory | One job runs at a time, two may wait. A long conversion can take minutes |
| Render may restart the service at any time | A running job is lost, and the app asks the user to start again |
| No permanent disk | Nothing is lost: files are deleted after each job anyway |

Render advises against using free services for production. Users can do everything in the browser tools
when the backend is asleep, suspended or removed.

Current numbers: [free services](https://render.com/docs/free) and
[bandwidth](https://render.com/docs/outbound-bandwidth).

## GitHub Pages instead of the static site

`pages.yml` publishes the files that CI has built and tested. Without further settings this is the
browser-only setup.

To connect it to a backend:

1. In the repository, add the Actions variable `VITE_API_ORIGIN` under **Settings > Secrets and
   variables > Actions > Variables**.
2. Set `PDF_TOOLS_ALLOWED_ORIGINS` of the backend to `https://<user>.github.io`, without the name of
   the repository.
3. Run the workflow again.

GitHub Pages cannot send headers of its own. The Content Security Policy still applies because it is in
the page, but the protection against being shown inside another website (`frame-ancestors`) is missing.
The files are also cached for a short time only.

## Headers of the static site

| Header | Why |
|---|---|
| `Content-Security-Policy: frame-ancestors 'self'` | Other websites cannot embed the app. The rest of the policy is in `index.html`, where the build adds the address of the backend |
| `X-Content-Type-Options: nosniff` | Files are only used as what they are |
| `Referrer-Policy: no-referrer` | Links do not tell other websites where the user came from |
| `Permissions-Policy` | The camera is for scanning. Microphone and location are off |
| `Cache-Control` for `/assets/*` | Names contain a hash of the content, so browsers can keep the files |

Another host needs the same headers, and `index.html` must not be cached for long.

## Taking the backend offline

Empty `VITE_API_ORIGIN`, deploy the web app, then suspend the backend. Server tools disappear from the
home page, and old links to them explain why. In the other order, users see that the server cannot be
reached.
