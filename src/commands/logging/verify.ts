import {
	type ChatInputCommandInteraction,
	type Guild,
	type GuildMember,
	MessageFlags, PermissionFlagsBits, type Role,
	SlashCommandBuilder, type User
} from "discord.js";
import {isOwnerOrAdmin} from "../../helpers/modAccess.js";
import {addCase, clearVerifyConfig, getVerifyConfig, setVerifyConfig} from "../../database/moderationDatabase.js";
import {logAsync} from "../../helpers/moderationLogger.js";

// <summary>
// Verification: /verify config (server owner / admins) picks the role to give and the role to remove,
// and /verify member (anyone allowed through ModAccess) applies that swap to a member and records a "verify" case.
// Slash and text commands share <see cref="VerifyAsync"/>.
// </summary>

export default {
	data: new SlashCommandBuilder()
		.setName('verify')
		.setDescription('Verify members, and choose which roles verifying gives and removes')
		.addSubcommand(subcommand =>
			subcommand
				.setName('member')
				.setDescription('Verify a member: gives the verified role and removes the unverified one')
				.addUserOption(option =>
					option
						.setName('user')
						.setDescription('Member to verify')
						.setRequired(true)
				)
				.addStringOption(option =>
					option
						.setName('note')
						.setDescription('Optional note saved with the case')
				),
		)
		.addSubcommand(subcommand =>
			subcommand
				.setName('fail')
				.setDescription('Failed verification: kick a member who still has the unverified (Visitor) role')
				.addUserOption(option =>
					option
						.setName('user')
						.setDescription('Member who failed verification')
						.setRequired(true)
				)
				.addStringOption(option =>
					option
						.setName('note')
						.setDescription('Optional note saved with the case')
				)
		)
		.addSubcommand(subcommand =>
			subcommand
				.setName('config')
				.setDescription('Owner/admin: choose the role to give and the role to remove')
				.addRoleOption(option =>
					option
						.setName('give_role')
						.setDescription('Role to give when verifying (e.g. Member)')
				)
				.addRoleOption(option =>
					option
						.setName('remove_role')
						.setDescription('Role to remove when verifying (e.g. Visitor)')
				)
				.addBooleanOption(option =>
					option
						.setName('reset')
						.setDescription('Remove the verification setup')
				)
		),

	async execute(interaction: ChatInputCommandInteraction) {
		if (!interaction.guild) {
			return await interaction.reply({content: "Moderation commands can only be used inside a server.", flags: MessageFlags.Ephemeral});
		}

		await interaction.deferReply({flags: MessageFlags.Ephemeral});

		const subcommand = interaction.options.getSubcommand();

		if (subcommand === "config") {
			await configureAsync(interaction);
		}

		const access = subcommand === "fail" ? "verifyfail" : "verify";

		/*
            if (!await ModAccess.CanUseAsync(database, guild, moderator, access))
            {
                await command.FollowupAsync(await ModAccess.DeniedAsync(database, guild, access), allowedMentions: AllowedMentions.None, ephemeral: true);
                return;
            }
            var verifyUser = sub.Options.FirstOrDefault(o => o.Name == "user")?.Value as SocketUser;
            var verifyNote = sub.Options.FirstOrDefault(o => o.Name == "note")?.Value as string ?? "";
            var verifyMember = verifyUser as SocketGuildUser ?? (verifyUser is null ? null : guild.GetUser(verifyUser.Id));
            var verifyResult = sub.Name == "fail"
                ? await Verification.FailAsync(database, logger, guild, moderator, verifyMember, verifyNote)
                : await Verification.VerifyAsync(database, logger, guild, moderator, verifyMember, verifyNote);
            await command.FollowupAsync(verifyResult, allowedMentions: AllowedMentions.None, ephemeral: true);
            return;
		*/
	}
}


async function configureAsync(interaction: ChatInputCommandInteraction) {
	if (!interaction.guild) return;
	if (!interaction.member) return;
	if (!isOwnerOrAdmin(interaction.guild, interaction.member as GuildMember)) {
		return await interaction.editReply("Only the server owner or an administrator can use `/verify config`.");
	}

	const give = interaction.options.getRole("give_role");
	const remove = interaction.options.getRole("remove_role");
	const reset = interaction.options.getBoolean("reset");

	if (reset) {
		clearVerifyConfig(interaction.guildId!);
		return await interaction.editReply("Verification setup removed. `/verify` won't work until you set it up again.");
	}

	if (!give && !remove) {
		return await interaction.editReply({content: describe(interaction.guild), allowedMentions: { parse: [] }});
	}

	if (!give) {
		return await interaction.editReply("Choose the role to give with `give_role`. `remove_role` is optional.");
	}

	if (remove !== null && remove.id === give.id) {
		return await interaction.editReply("The role to give and the role to remove must be different.");
	}

	for (const role of [give, remove].filter(i => i !== null)) {
		if (role.id === interaction.guildId || role.managed) {
			return await interaction.editReply({content: `${role} can't be handed out (it's @everyone or managed by an integration). Pick a normal role.`, allowedMentions: { parse: [] }});
		}
		if (role.position >= interaction.guild.members.me!.roles.highest.position) {
			return await interaction.editReply({content: `I can't manage ${role} because it's above (or equal to) my highest role. ` +
				"Drag my role above it in Server Settings → Roles, then run this again.",
				allowedMentions: { parse: [] }});
		}
	}

	setVerifyConfig(interaction.guildId!, give.id, remove?.id);
	await interaction.editReply({content: "Saved.\n" + describe(interaction.guild), allowedMentions: { parse: [] }});
}

function describe(guild: Guild) {
	const config = getVerifyConfig(guild.id);
	if (!config) {
		return "Verification isn't set up. Run `/verify config give_role:@Member remove_role:@Visitor` (`remove_role` is optional).";
	}
	return `\`/verify\` gives <@&${config.GiveRoleId}>` +
	(config.RemoveRoleId !== null ? ` and removes <@&${config.RemoveRoleId}>.` : ` and removes nothing.`) +
		"\nWho can run `/verify`: administrators, members with Manage Roles, or roles you pick for it with `/configure`. " +
	"Use `reset:True` to remove this setup.";
}

// <summary>
// "Failed to verify": kicks a member, but only one who still has the unverified role set with /verify config
// (the role that /verify member removes). Records a normal "kick" case.
// </summary>
async function failAsync(guild: Guild, moderator: User, target: User | null, note: string) {
	const config = getVerifyConfig(guild.id);
	if (!config?.RemoveRoleId) return "No unverified role is set. A server owner can choose one with `/verify config remove_role:@Visitor`.";
	if (!target) return "That user isn't currently a member of this server.";
	if (target.bot) return "Bots can't be put through verification.";
	if (target.id === moderator.id) return "You can't do that to yourself.";
	if (target.id === guild.ownerId) return "You can't kick the server owner.";

	const targetMember = await guild.members.fetch(target);

	const visitor = await guild.roles.fetch(config.RemoveRoleId);
	if (!visitor) return "The unverified role no longer exists. Run `/verify config` again.";
	if (!targetMember.roles.valueOf().some(r => r.id === visitor.id)) return `This only works on members who still have ${visitor}. ${target} doesn't, so use \`/kick\` if you really need to remove them.`;
	if (targetMember.roles.valueOf().some(r => r.id === config.GiveRoleId)) return `${target} already has the verified role, so this isn't a failed verification..`;

	if (!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) return "I need the **Kick Members** permission to do that.";
	if (targetMember.roles.highest.position >= guild.members.me!.roles.highest.position) return "That member's highest role is at or above mine, so I can't kick them. Move my role higher in Server Settings → Roles.";
	if (moderator.id !== guild.ownerId && targetMember.roles.highest.position >= (await guild.members.fetch(moderator)).roles.highest.position) return "Your highest role must be above the member's highest role.";

	const reason = "Failed verification" + (note === null ? "" : `: ${note.trim()}`);

	try {
		await target.send(`You were removed from **${guild.name}** because verification wasn't completed.`);
	} catch (e) { /* DMs may be closed; the kick still goes ahead. */ }

	try { await targetMember.kick(reason); }
	catch (e) { return `Discord refused that action: ${e}` }

	const caseId = addCase(guild.id, target.id, moderator.id, "kick", reason);
	await logAsync(guild, caseId, "kick", target.id, target.username, moderator, reason);
	return `Removed ${target} for failing verification. Case \`#${String(caseId).padStart(4, '0')}\`.`;
}

// <summary>Applies the configured role swap. Returns the message to show the moderator (success or the reason it failed).</summary>
async function verifyAsync(guild: Guild, moderator: User, target: User | null, note: string) {
	const config = getVerifyConfig(guild.id);
	if (!config) return "Verification isn't set up yet. A server owner can set it up with `/verify config`.";
	if (!target) return "That user isn't currently a member of this server.";
	if (target.bot) return "Bots can't be verified.";
	if (target.id === moderator.id) return "You can't verify yourself.";

	const give = await guild.roles.fetch(config.GiveRoleId);
	if (!give) return "The role to give no longer exists. Run `/verify config` again.";
	const remove = config.RemoveRoleId !== null ? await guild.roles.fetch(config.RemoveRoleId) : null;

	const targetMember = await guild.members.fetch(target);

	const hasGive = targetMember.roles.valueOf().some(r => r.id === give.id);
	const hasRemove = remove !== null && targetMember.roles.valueOf().some(r => r.id === remove.id);
	if (hasGive && !hasRemove) return `${target} is already verified.`;

	const modMember = await guild.members.fetch(moderator);

	// Roles are changed by the bot, so the bot must be able to manage them; moderators can't hand out roles above their own.
	const touched: Role[] = [];
	if (!hasGive) touched.push(give);
	if (hasRemove) touched.push(remove);
	if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) return "I need the **Manage Roles** permission to do that.";
	if (touched.some(r => r.position >= guild.members.me!.roles.highest.position)) return "One of the verification roles is above my highest role, so I can't change it. Move my role higher in Server Settings → Roles.";
	if (!isOwnerOrAdmin(guild, modMember) && touched.some(r => r.position >= modMember.roles.highest.position)) return "You can't hand out or take away roles that are above your own highest role.";

	const reason = `Verification by ${moderator.username}: ${!note ? "Verified" : note.trim()}`;

	try {
		if (!hasGive) await targetMember.roles.add(give.id, reason.substring(0, 511));
		if (hasRemove) await targetMember.roles.remove(remove.id, reason.substring(0, 511));
	} catch (e) {
		return `Discord refused that action: ${e}`;
	}

	const caseId = addCase(guild.id, target.id, moderator.id, "verify", reason);
	await logAsync(guild, caseId, "verify", target.id, target.username, moderator, reason);
	return `Verified ${target}: ` + (hasGive ? "" : `added ${give}`) +
		(hasRemove ? (hasGive ? "": ", ") + `removed ${remove}` : '') + `. Case \`#${String(caseId).padStart(4, '0')}\`.`
}