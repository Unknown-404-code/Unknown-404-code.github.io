# Contact corner: design

Date: 2026-11-15. Status: approved in conversation.

## Intent

The `contact` menu entry stops being a "coming soon" stub. On the desk, right of the PC, stand a
rotary phone, a ruled index card with the owner's contact details, a fountain pen and a coffee mug.
Typing `contact` flies the camera down to the card. Each line on the card is a link.

## What the owner said

- An old phone (the supplied Western Electric 500 model) on the desk, right of the computer.
- A piece of paper by it with email, phone number and, if it reads better there, social links.
- Supplied a pen model and a mug model for atmosphere, with their Sketchfab links for the credits.
- Details: email, phone, GitHub, LinkedIn.

## Decisions (mine, approved)

- Socials go on the same card: one place to look.
- The card lies in front of the phone with a corner under it, so the text stays readable.
- The card is typed (Courier Prime) on a ruled index card drawn on a canvas.
- Not built: ringing, lifting the handset, turning the dial.

## Approaches

1. **Card as a canvas texture in the scene, lines found by raycast UV.** Same way the certificates
   and book pages work. Picked: fits the room, no new machinery.
2. HTML overlay with real links once the camera arrives. Easier links, but breaks the room.
3. Print the details in the terminal only. Smallest, but there is no contact corner then.

## Behaviour

- `contact` prints "Reaching for the phone..." and flies to the `contact` station: looking down at
  the phone and card on a wide screen, at the card alone on a portrait phone.
- Hovering a line underlines it and shows a pointer. Clicking it opens the link: `mailto:` and
  `tel:` in place, web links in a new tab.
- Back button or Escape returns to the terminal.
- If a model fails to load, the card is still there: it is drawn, not loaded.
- The screen-reader mirror and the classic page list the same links as real anchors.

## Content

`src/config/contact.json`: a list of `{ id, label, value, url }`. `value` is what the card shows.
`url` may be `https://`, `http://`, `mailto:` or `tel:`. `site.contactLinks` is removed.

## Dev mode

`add contact` and `edit contact <id>` open a form: label, id, value, link. Saved through the
existing `/__dev/save` with kind `contact`. Uploads stay limited to certificates and projects.
Removing a line still means editing the JSON by hand, as with certificates and projects.

## Models

Sources in `assets-src/{phone,pen,mug}` (licence files committed, heavy source files ignored).
`scripts/build-props.sh` writes `public/models/{phone,pen,mug}.glb`: textures to WebP at 1024, the
phone simplified from 182k triangles, geometry meshopt-compressed. The phone's glass loses its
transmission (it would cost a second render of the room) and becomes plain see-through plastic.
Only the fountain pen from the pen pack is used. All three are CC BY 4.0 and go in the credits.

## Left to the builder

Exact positions, the camera framing numbers, ambient level at the station, card size and type size:
tuned by eye in the browser.
