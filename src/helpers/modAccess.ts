// FurryTeens only: access is fixed in code to these roles (role IDs only exist in that server). Every other server
// keeps using /configure and the normal Discord permissions. The server owner and administrators can always use everything.
import { type Snowflake } from "discord.js";

type staticArray<T> = Readonly<T[]>;
type hardRoles = staticArray<Snowflake>;
export const fixedGuildId: Readonly<Snowflake> = "1399071925979840562";
const verifyRoles: hardRoles = ["1573536403931799613"];                          // /verify member and /verify fail
const warnMuteRoles: hardRoles = ["1443336362580508803"];                        // /warn and /mute
const otherRoles: hardRoles = ["1404124299882922134", "1538541989543542896"];    // everything else
