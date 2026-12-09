# binday

> A free, open-source mobile app that reminds you when to put out the trash in Switzerland.
> Pick your address once, choose the waste types you care about (paper & carton, household waste, green waste…),
> set when you want to be reminded — and get notified on your phone, year after year, without opening the app again.

**Status:** 🟡 Building v1. See the [project board](https://github.com/users/LeandroVP/projects/3) and [milestones](../../milestones).

## Scope of v1

- 📍 Basel-Stadt addresses (other cities later, via pluggable data providers)
- 🤖 Android, free on Google Play (not published yet); iOS planned. Requires Google Play services.
- 🔔 Several configurable reminders per waste type (e.g. the evening before at 20:00 *and* the same morning at 07:00)
- 📅 Export pickup dates to your phone calendar
- 🌐 German & English
- 🔒 No account, no tracking. Reminders are sent by binday's small backend in Switzerland, which stores only your collection zone and reminder settings, never your address.

## Documentation

| Document | Status |
|---|---|
| [Requirements](docs/01-requirements.md) | Approved (v1.2) |
| [UX flows, design & prototype](docs/02-ux/README.md) — [open the prototype](https://leandrovp.github.io/binday/mockups/) | Approved |
| [Architecture](docs/03-architecture.md) & [decision records](docs/adr/README.md) | In review |

## Development

See the [development guide](docs/development.md) for prerequisites, commands and the repository layout.

## Data sources

- Collection dates: [Kanton Basel-Stadt open data](https://data.bs.ch/explore/dataset/100096/) — CC BY 4.0
- Address search: [swisstopo / geo.admin.ch](https://docs.geo.admin.ch/access-data/search.html) — © swisstopo

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). `main` is protected: every change goes through a pull request with passing checks.

## License

[MIT](LICENSE)
