import {Colors, EmbedBuilder, type Guild, type Snowflake, type User} from "discord.js";
import {getLogChannel} from "../database/moderationDatabase.js";

export async function logAsync(guild: Guild, caseId: bigint, action: string, targetId: Snowflake,
															 targetName: string, moderator: User, reason: string, durationMinutes: number | null = null) {
	const channelId = getLogChannel(guild.id);
	if (!channelId) return;
	const channel = await guild.channels.fetch(channelId)
	if (!channel || !channel.isSendable()) return;

	const embedColor = (action: string) => {
		switch (action) {
			case "ban":
				return Colors.DarkRed;
			case "kick":
			case "timeout":
				return Colors.Orange;
			case "warn":
				return Colors.Gold;
			case "untimeout":
			case "unban":
				return Colors.Green;
			default:
				return Colors.Blue;
		}
	}

	const embed = new EmbedBuilder()
		.setTitle(`Moderation Case #${String(caseId).padStart(4, '0')} · ${action}`)
		.setColor(embedColor(action))
		.addFields([
			{ name: "User", value: `<@${targetId}>\\n\`${targetName}\` (\`${targetId}\`)`, inline: true },
			{ name: "Moderator", value: `${moderator}\\n\`${moderator.id}\``, inline: true },
			{ name: "Reason", value: reason.trim() === null ? "No reason provided" : (reason.length > 1024 ? reason.substring(0, 1023) + "…" : reason)}
		])
		.setTimestamp(new Date())
		.setFooter({text: `Guild: ${guild.name} · ${guild.id}`});

	if (durationMinutes !== null) embed.addFields({ name: "Duration", value: `${durationMinutes} minute(s)`, inline: true});

	await channel.send({embeds: [embed]});
}

export async function logSystemAsync(guild: Guild, title: string, description: string) {
	const channelId = getLogChannel(guild.id);
	if (!channelId) return;
	const channel = await guild.channels.fetch(channelId);
	if (!channel || !channel.isSendable()) return;
	const embed = new EmbedBuilder()
		.setTitle(title)
		.setDescription(description)
		.setColor(Colors.Blue)
		.setTimestamp(new Date());
	await channel.send({embeds: [embed]});
}