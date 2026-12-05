> **Not used.** Mapbox was dropped on 2026-12-05 (see `docs/decisions/mapbox-dropped.md`). OpenStreetMap through Leaflet is the plan for the later map feature (issue #40). This note is kept as a record of the 2026-11-02 exploration; the body below is unchanged.

# Mapbox Geocoding API (v6, forward search): exploration notes

AI Golf Caddie · Noah Kallor · 2026-11-02

All calls below were made on 2026-11-02 against `https://api.mapbox.com/search/geocode/v6/forward`. Documentation facts were read from Mapbox's official pages on the same day; anything I could not confirm there is marked **TO VERIFY**. This is exploration only: no app code uses Mapbox.

## Why Mapbox

AI Caddie could use Mapbox to turn a course name into a location, so a golfer picks a course by what they type and the app knows roughly where it is (for example to sort courses by distance, or to back the "course not found" fallback). It would be an outside lookup on the start-round screen only. The club recommendation path stays offline and makes no network call.

## Before writing code

### 1. How do you prove who you are?

- **Access token in the query string.** Every request carries `access_token=<token>`. The Geocoding page lists it as "A valid Mapbox access token." (https://docs.mapbox.com/api/search/geocoding/)
- **Token types.** The Tokens page says the token format starts with "A literal value of either `pk` (public token), `sk` (secret token), or `tk` (temporary token)." (https://docs.mapbox.com/api/accounts/tokens/)
- **Public (`pk.`) vs secret (`sk.`).** "A public token can only contain public scopes, while a secret token can contain both public and secret scopes." (https://docs.mapbox.com/api/accounts/tokens/) Mapbox's token guide warns: "Do not expose access tokens with secret scopes. Secret token API requests should never be exposed to the client," and that any token placed on a public webpage or in source code "will be visible to anyone who makes an effort to look for it." (https://docs.mapbox.com/accounts/guides/tokens/)
- **Temporary (`tk.`) tokens** expire at a set time, no more than one hour out, and cannot be revoked or updated. (https://docs.mapbox.com/api/accounts/tokens/)
- **TO VERIFY:** which token types may call the Geocoding API (the Geocoding page says only "a valid Mapbox access token" and names no scope), and whether `tk.` tokens are meant for browser code.
- **Consequence for this project:** the pages are static files with no build step, so anything a page uses is downloaded by the browser. Only a public token could ever go in a page; a secret token could not.

### 2. What are the limits?

- **Rate limit:** "The default Geocoding API rate limit is 1000 requests per minute, but can be adjusted on a per-account basis." Over the limit: "An HTTP error code of `429` will be returned if the rate limit is reached." The documented error is `Rate limit exceeded`, status `429`. (https://docs.mapbox.com/api/search/geocoding/, "Geocoding restrictions and rate limits")
- **Free quota:** the pricing page lists the Temporary Geocoding API as free "up to 100,000" requests per month, then $0.75 per 1,000 for 100,001 to 500,000, $0.60 for 500,001 to 1,000,000, and $0.45 above that. (https://www.mapbox.com/pricing) Usage is billed per request, and with autocomplete on, "each user keystroke counts as one request."
- **Permanent Geocoding** (`permanent=true`) has no free tier on the pricing page ($5.00 per 1,000 up to 500,000, then $4.00), and storing permanent results "requires that you have a valid credit card on file or an active enterprise contract." (https://docs.mapbox.com/api/search/geocoding/, "Storing Geocoding Results")
- **TO VERIFY:** what exactly happens to a given account after the free 100,000 (automatic billing vs. requests blocked); I did not find that stated on the pages read.
- **TO VERIFY:** rate-limit response headers. The docs pages I read do not document any. (In the real responses I received, the header `access-control-expose-headers` lists `x-rate-limit-interval`, `x-rate-limit-limit`, `x-rate-limit-remaining` and `x-rate-limit-reset`, so such headers appear to exist, but that is my observation, not documentation.)

### 3. What does one request look like?

- **Method and URL:** `GET https://api.mapbox.com/search/geocode/v6/forward?q={search text}&access_token={token}`. There is no request body.
- **Parameters used here:** `q` (required, URL-encoded text, at most 20 words and 256 characters), `limit` ("The default is `5` and the maximum supported is `10`"), and `access_token`. Others in the docs include `types`, `country`, `proximity`, `bbox`, `language` and `permanent` (default `false`).
- **Response:** JSON, a GeoJSON `FeatureCollection` with a `features` array (ordered by relevance) and an `attribution` string. Each feature has an `id`, a `Point` geometry with `[longitude, latitude]`, and `properties` such as `mapbox_id`, `feature_type`, `name`, `full_address`, `place_formatted`, `coordinates`, `bbox` and `context`. Observed `content-type`: `application/vnd.geo+json; charset=utf-8`.

## Key handling

- I pasted the Mapbox key into `.env` myself, in my editor, as `MAPBOX_KEY`. The agent was only told the variable name `MAPBOX_KEY`; the value was never given to it in chat, and it was never printed or shown.
- `.env` is gitignored. Checked on 2026-11-02, before this file was created:
  - `.gitignore` line 2 is `.env`.
  - `git check-ignore -v .env` reports `.gitignore:2:.env  .env`.
  - `git ls-files --error-unmatch .env` reports the path is not known to git (not tracked).
  - `git status --short` printed nothing (clean working tree), so `.env` is not listed.
  - `git status --short --ignored` lists `!! .env`, meaning it is present and ignored.
- In everything below the key appears only as `$MAPBOX_KEY`.

## Call 1: working request

- **Method:** `GET`
- **URL:** `https://api.mapbox.com/search/geocode/v6/forward?q=Pebble+Beach+Golf+Links&limit=1&access_token=$MAPBOX_KEY`
- **Sent:** header `Accept: application/json`, no body.
- **Status:** `200 OK`
- **Response:** `content-type: application/vnd.geo+json`. A GeoJSON `FeatureCollection` with one feature at `[-121.950076, 36.569608]`, named "Pebble Beach", `feature_type: "place"`, full address "Pebble Beach, California, United States", with a bounding box and county/state/country context. This is the town, not the golf course itself.

## Call 2: bad requests

Each changed one thing from Call 1 (same method, URL shape, key and headers). My expectation was that Mapbox would reject each of them. It did not.

| What I changed | Why I expected an error | Status | What came back |
|---|---|---|---|
| `limit=999` | Documented maximum is 10 | 200 | 10 features (clamped to the maximum) |
| `q=` (empty) | A search needs text | 200 | `"features": []`, no error |
| `limit=abc` | Non-number for an integer parameter | 200 | 5 features (the default) |

I did not get a 4xx from these attempts.

## Call 3: wrong key

Same request as Call 1 with only the token changed, using fake tokens only (the real key was not read for these runs):

- a made-up, well-formed-looking `pk.` token, and
- the plain string `not-a-real-key`.

Both returned `401 Unauthorized` with an identical body: `{"message": "Not Authorized - Invalid Token", "error_code": "INVALID_TOKEN"}`. There was no `WWW-Authenticate` header.

| | Call 1 (real key) | Call 3 (fake tokens) |
|---|---|---|
| Status | `200 OK` | `401 Unauthorized` |
| `content-type` | `application/vnd.geo+json; charset=utf-8` | `application/json; charset=utf-8` |
| Body shape | GeoJSON `FeatureCollection` (`features`, `attribution`) | Two-field error object (`message`, `error_code`) |
| Data returned | One feature (Pebble Beach) | None |

Mapbox did not distinguish the made-up `pk.` token from the garbage string. The 401 responses also carried `cache-control: max-age=432000,...` (the same as the successes), so an error response is marked cacheable for five days.

## Findings for AI Caddie

- **Lenient about parameters, strict about the key.** Out-of-range, empty and non-numeric values were all accepted, while a bad token was refused at once.
- **Treat 401 as a configuration error and do not retry.** The token is wrong or missing, and sending the same request again cannot fix it.
- **Treat 200 with empty or unexpected results as a normal case.** An empty `features` list, or a result of the wrong kind, is not an error status, so the app has to check what came back.
- **A default search returned the town, not the course.** My first guess was that a POI-focused search would be the next thing to try. Mapbox's docs change that: the Geocoding v6 page says it "no longer provides POI data (use the Search Box API for POI search)", and the `types` filter for forward search lists `country`, `region`, `postcode`, `district`, `place`, `locality`, `neighborhood`, `street` and `address`, with no `poi`. (https://docs.mapbox.com/api/search/geocoding/) The Search Box API is the documented route for POIs. **TO VERIFY:** that it can find golf courses (I did not open its docs).
- **Retention and display terms need a Terms of Service check before caching in Firestore.** The attribution notice on every response ends "This response and the information it contains may not be retained." The docs say "Temporary results are not allowed to be cached, while Permanent results are allowed to be cached and stored indefinitely," and Permanent requires `permanent=true`, a card on file, and has no free tier. The pricing page also says responses may only be used "in conjunction with a Mapbox map", and AI Caddie shows no map today. (https://docs.mapbox.com/api/search/geocoding/ and https://www.mapbox.com/pricing)

## Sources

- https://docs.mapbox.com/api/search/geocoding/
- https://docs.mapbox.com/api/accounts/tokens/
- https://docs.mapbox.com/accounts/guides/tokens/
- https://www.mapbox.com/pricing
