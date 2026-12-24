# Weight requirements

Source: project owner request, 2026-12-24.

> Replace the hello word mcp with our first domain called ‘weight’. We want to use vertical slice architecture in the core/ folder which contains interface and implementation as well for a given domain. The weight domains implementation should use sqlite and  event sourcing. The ‘weight’ domain is the given person’s current body weight. We want to expose these methods:
> - log(): log the current weight
> - adjust(): adjust a previously logged weight
> - getLatest(): get the latest weight value
> - list(): list 100 and cursor paginate
