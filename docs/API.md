# Pawfolio HTTP API

JSON in, JSON out. Send `authorization: Bearer <token>` for anything that needs a signed-in human.
The full route list is served live at `GET /openapi.json`.

Errors always look like `{"error": {"code": "not_found", "message": "post not found"}}`.

| Status | Code | Meaning |
|---|---|---|
| 400 | `invalid` | Bad input |
| 401 | `unauthorized` | Sign in first, or the session expired |
| 403 | `forbidden` | Signed in, but not allowed |
| 404 | `not_found` | Missing, or hidden from you (hidden posts look missing on purpose) |
| 409 | `conflict` | Duplicate (handle taken, already friends) |
| 429 | `rate_limited` | Slow down; see `retry-after` |

## The founding story with curl

```sh
API=http://127.0.0.1:3000

# Dave signs up and adds Buck
DAVE=$(curl -s $API/auth/register -H 'content-type: application/json' \
  -d '{"email":"dave@example.com","handle":"dave","displayName":"Dave","password":"buck-is-a-good-boy"}' | jq -r .token)
curl -s $API/pets -H "authorization: Bearer $DAVE" -H 'content-type: application/json' \
  -d '{"handle":"buck","displayName":"Buck","species":"dog","breed":"Labrador"}'

# Chris signs up and adds Cornelius
CHRIS=$(curl -s $API/auth/register -H 'content-type: application/json' \
  -d '{"email":"chris@example.com","handle":"chris","displayName":"Chris","password":"cornelius-basks"}' | jq -r .token)
curl -s $API/pets -H "authorization: Bearer $CHRIS" -H 'content-type: application/json' \
  -d '{"handle":"cornelius","displayName":"Cornelius","species":"lizard"}'

# Dave and Chris become friends
curl -s $API/me/friend-requests -H "authorization: Bearer $DAVE" -H 'content-type: application/json' -d '{"handle":"chris"}'
curl -s -X POST $API/me/friend-requests/dave/accept -H "authorization: Bearer $CHRIS"

# Buck and Cornelius are now friends, with the reason
curl -s $API/profiles/buck/friends
# [{"pet":{"handle":"cornelius",...},"reasons":["guardians_are_friends"],"because":["@dave and @chris are friends"]}]
```

## Posting

```sh
# 1. Upload the raw file. The server checks the bytes, not the content-type.
URL=$(curl -s $API/uploads -H "authorization: Bearer $DAVE" --data-binary @buck.jpg | jq -r .url)
# 2. Post it, tagged with Buck
curl -s $API/posts -H "authorization: Bearer $DAVE" -H 'content-type: application/json' \
  -d "{\"pets\":[\"buck\"],\"media\":[{\"kind\":\"image\",\"url\":\"$URL\",\"alt\":\"Buck at the beach\"}],\"caption\":\"#beachday\",\"visibility\":\"friends\"}"
# 3. Chris likes it as Cornelius
curl -s $API/posts/$POST_ID/likes -H "authorization: Bearer $CHRIS" -H 'content-type: application/json' -d '{"as":"cornelius"}'
```

## Routes by area

- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/logout-everywhere`, `POST /auth/password`, `GET /me`, `DELETE /me`
- **Profiles and pets:** `GET|PATCH /profiles/:handle`, `POST /pets`, `GET /profiles/:handle/pets`, `GET /profiles/:handle/guardians`,
  `POST /pets/:handle/guardians`, `DELETE /pets/:handle/guardians/:human`, `POST /pets/:handle/transfer`, `POST|DELETE /pets/:handle/memorial`
- **Graph:** `GET /me/friends`, `GET|POST /me/friend-requests`, `POST /me/friend-requests/:handle/accept|decline`, `DELETE /me/friends/:handle`,
  `GET /me/friend-suggestions`, `GET /profiles/:handle/friends`, `GET /profiles/:handle/mutual-friends`,
  `POST|DELETE /profiles/:handle/follow`, `GET /profiles/:handle/followers|following`, `POST /me/blocks`, `DELETE /me/blocks/:handle`,
  `POST /pets/:handle/playdates`, `POST /pets/:handle/playdates/:other/accept`, `DELETE /pets/:handle/playdates/:other`
- **Content:** `POST /uploads`, `GET /uploads/:name`, `POST /posts`, `GET|PATCH|DELETE /posts/:id`, `GET|POST|DELETE /posts/:id/likes`,
  `GET|POST /posts/:id/comments`, `DELETE /comments/:id`
- **Feeds:** `GET /feed`, `GET /profiles/:handle/posts`, `GET /hashtags/:tag/posts`, `GET /hashtags/trending` (pages: `?limit=&cursor=`)
- **Inbox and search:** `GET /me/notifications`, `POST /me/notifications/read`, `GET /search?q=&kind=&species=`
