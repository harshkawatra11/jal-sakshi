# JAL SAKSHI console, design spec

## Who reads it, and where

A tanker desk engineer in Jaisalmer, at a desk in a bright room, in May heat, deciding which villages get water in the next three days. The page is light because the room is. The data is dense because the decision is.

## Idea

The interface is quiet and the water is not. Chrome is white and grey. One indigo marks what a person can press or has picked. Water teal, storm gold and madder red are kept for the state of the district and never used for decoration.

The sign of the product is the tanka, the Thar's covered village cistern. A small tank filled to its level stands for a village wherever a village appears: on the map, in the queue, on the shelf under the map, in the sheet. Dunes and the sun mark the time of day in the sidebar.

Every screen answers three questions in this order: what is true, why, and what changes if you act. Any number that a decision would move is written as before and after.

## Colour

| Token | Value | Use |
|---|---|---|
| `indigo-900` | #182036 | text |
| `ink-500` | #596378 | second text, 5.6:1 on the ground |
| `cloth-50` | #f3f5f8 | ground |
| `cloth-25` | #f8f9fb | sunk areas inside a card |
| `line` | #e2e6ed | card edges and rules |
| `line-strong` | #c6cdd9 | control edges |
| `indigo-600` | #2c4a9e | the one accent: actions, picked, the plan |
| `indigo-50`, `indigo-100` | #eef2fb, #d3dcf2 | picked rows, pale plan |
| `water-600`, `700`, `100`, `50` | #0f7c86, #0a5f67, #cde6e8, #e9f5f5 | water, holds, good |
| `stone-400`, `800`, `50` | #d9a441, #75500e, #fbf3e2 | storm, waiting |
| `madder-600`, `50` | #a62b32, #fbeeee | short, broken, held |

Status is a soft tint with dark text and a shape or a word, never a saturated block and never colour alone.

Series keep one colour everywhere. Plans: replanned or JAL SAKSHI indigo, carry on grey #6b7488, fixed rota gold #b9811f, bad luck madder dashed. Wells: Baramsar indigo, Mulsagar teal, Kuchhadi gold, always named.

## Type

IBM Plex Sans, with IBM Plex Sans Devanagari for Hindi and IBM Plex Mono for codes, times and hashes. One family in three cuts, self hosted, and its figures share one width so columns line up.

| Role | Size and weight |
|---|---|
| Figure | 26, 500, tight |
| Page name | 17, 600 |
| Finding (panel title) | 15, 600 |
| Body, rows | 13, 400, with 500 for the name of a thing |
| Note, labels | 12, 400 |
| Chart ticks, tags | 11, 400 |

One semibold line leads each panel. Nothing else in the panel is semibold except the number that proves it.

## Space and shape

4 px grid. Card padding 14, gap between cards 10. Cards 10 px radius, controls 8, tags 5. One hairline edge and a 1 px soft shadow. Only drawers and dialogs float.

## Card anatomy

1. The finding: one plain sentence with a number.
2. What the block is, in grey, with its label: MODEL, SIMULATED or REAL.
3. The evidence.
4. If it needs one, a grey line that says how to read it.

## Charts

One axis each. Hairline grid. Direct labels before legends. Values in ink, not in the series colour. Marks at least 2 px, bars with a 2 px outer radius. Every mark answers to pointer and keyboard. Light to dark in one hue for chance. Before is grey or hollow, after is solid.

## Motion

150 to 250 ms, `cubic-bezier(0.23, 1, 0.32, 1)`. Motion only shows cause: a tanker along its road, sand in the wind's direction, and on a replan the four steps arriving in the order they happened. Nothing animates on page load. Reduced motion turns all of it off.

## Fit

Desk sizes from 1200 by 640 show one screen with no scroll. Long lists page. At 1800 by 900 and up the whole console is drawn 1.15 times larger. Below that the panels stack.

## Parts

`Shell`, `Horizon`, `Panel`, `Tag`, `Chip`, `Segments`, `Paged`, `Drawer`, `Tip`, `Tank`, `Shift` (before and after), `TankShelf`, `Staircase`, `TankChart`, `TankerChart`, `ReplanBand`, `Presets` (ready made lab tests), the proof band on Outcomes (steps that fill like tanks), and `Scene` (the Thar cutaway on the home page).
