import {
	type Guild,
	type GuildMember,
	PermissionFlagsBits,
	type Snowflake,
} from "discord.js";

// FurryTeens only: access is fixed in code to these roles (role IDs only exist in that server). Every other server
// keeps using /configure and the normal Discord permissions. The server owner and administrators can always use everything.
type AccessID = Readonly<Snowflake>;
export const fixedGuildId: AccessID = "1399071925979840562";
const verifyRoles: AccessID[] = ["1573536403931799613"];                          // /verify member and /verify fail
const warnMuteRoles: AccessID[] = ["1443336362580508803"];                        // /warn and /mute
const otherRoles: AccessID[] = ["1404124299882922134", "1538541989543542896"];    // everything else

export const isOwnerOrAdmin = (guild: Guild, member: GuildMember) => member.id == guild.ownerId || member.permissions.has(PermissionFlagsBits.Administrator);