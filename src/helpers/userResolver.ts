import {type Guild} from "discord.js";

export async function getUserAsync(input?: string, guild?: Guild) {
	// checks
	if (!guild || !input || input.trim().length === 0) {
		return null;
	}
	input = input.trim();

	// mention
	const mention = input.match(/^<@!?(?<id>\d+)>$/);
	if (mention?.groups) return await fetchByIdAsync(guild, mention.groups["id"]!);

	// id
	if (/^[0-9]{0,20}$/.test(input)) return await fetchByIdAsync(guild, input);

	// search cache
	const cached = guild.members.cache.find(m =>
		matches(input, m.user.username) ||
		matches(input, m.nickname) ||
		matches(input, m.user.globalName));
	if (cached) return cached;

	// discord api
	try
	{
		return await guild.members.fetch(input);
	}
	catch (error)
	{
		return null;
	}
}

const matches = (input: string, candidate?: string | null)=> candidate !== null && candidate?.toLowerCase() === input.toLowerCase();

// Cache first, then the API. A failed lookup is "not found", never an exception.
async function fetchByIdAsync(guild: Guild, rawId: string) {
	try {
		return await guild.members.fetch(rawId);
	} catch (error) {
		return null;
	}
}