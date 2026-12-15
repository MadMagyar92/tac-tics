# tac-tics

A tactics engine. Its rules are held as definitions and objects in configuration, and an HTTP API serves them to a browser UI.

## Packages

| Package | What it is |
|---|---|
| `@tac-tics/api` | Types common to every game: definitions, objects, actions, routes and the services that hold them |
| `@tac-tics/app` | Code common to every game: the definition, object and action services, their validators and routers |
| `@tac-tics/api-aw` | Advance Wars types: the definitions, objects and actions of its units, terrain, outposts, maps and games |
| `@tac-tics/app-aw` | Advance Wars rules. [Its README](packages/app-aw/README.md) tracks what is in place and what is left |
| `@tac-tics/config` | Definitions and objects as JSON |
| `@tac-tics/server` | The HTTP API. [Its README](packages/server/README.md) lists the routes |
| `@tac-tics/client` | The browser UI. [Its README](packages/client/README.md) covers running it |

## Roadmap

### Phase 1: Advance Wars 1 MVP

Develop an Advance Wars 1 MVP clone with configurable metadata and schema. Definitions describe each kind of unit, terrain, outpost, map and game, and objects hold the state of an entire game.

`api-aw` and `app-aw` are the completed implementations of this phase. Product Complete features are unchecked in the [app-aw README](packages/app-aw/README.md).

### Phase 2: Extend the base @tac-tics API

Move common code from `api-aw` and `app-aw` into `api` and `app`. Unit, Terrain, Map and Game are examples of objects that may belong there. With the common code in the base packages, they can grow in two directions:

- **Horizontal: Advance Wars 2 and Dual Strike**, mostly through configuration, as outlined in the app-aw README under Advance Wars 2 and Dual Strike content.
- **Vertical: Final Fantasy Tactics and Final Fantasy Tactics Advance**, mostly through code in a new pair of packages beside `api-aw` and `app-aw`.

The packages `api-aw` and `app-aw` only apply to Advance Wars content, such as funds, deploys, captures and fuel.

### Phase 3: Final Fantasy Tactics MVP

Put Phase 2 to the test by implementing the battle system of Final Fantasy Tactics on the base packages. Only the battles are in scope. The character-building RPG side, such as job progression and learning abilities, is not.
