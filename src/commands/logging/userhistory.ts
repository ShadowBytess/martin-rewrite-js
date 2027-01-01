import {
  type ChatInputCommandInteraction, Colors, EmbedBuilder,
  escapeMarkdown,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder, type Snowflake
} from "discord.js";
import {getUserAsync} from "../../helpers/userResolver.js";
import {getUserChanges, type UserChange} from "../../database/loggingDatabase.js";
import {AvatarUrls} from "../../helpers/avatarUrls.js";

export default {
  data: new SlashCommandBuilder()
    .setName("userhistory")
    .setDescription("View a member's logged username, avatar and nickname changes")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addStringOption(option =>
      option
        .setName("user")
        .setDescription("Mention, user ID, username or nickname")
        .setRequired(true)
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild() || !interaction.guild) {
      return await interaction.reply({content: "This command can only be used inside a server.", flags: MessageFlags.Ephemeral});
    }

    await interaction.deferReply({flags: MessageFlags.Ephemeral});

    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers) && !interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return await interaction.editReply("You need **Moderate Members** to view user history.");
    }

    const input = interaction.options.getString("user", true);
    const member = await getUserAsync(input, interaction.guild);

    let userId = member?.id;

    if (!userId && (/^\d+$/.test(input.trim()))) userId = input.trim();
    if (!userId) {
      return await interaction.editReply(`I couldn't find a member matching \`${escapeMarkdown(input)}\`.`);
    }

    const history = await buildHistoryAsync(interaction.guildId, userId);
    if (!history) {
      await interaction.editReply(`No username, avatar or nickname changes logged for <@${userId}>.`);
    } else {
      await interaction.editReply({embeds: [history]});
    }
  }
}

// <summary>Latest logged changes for a member, or null when there are none. Shared by /userhistory and the prefix command.</summary>
async function buildHistoryAsync(guildId: Snowflake, userId: Snowflake) {
  const changes = getUserChanges(guildId, userId, 15);
  if (changes.length === 0) return null;

  let description = changes.map(c => describe(c, guildId)).join("\n");
  if (description.length > 4000) description = description.substring(0, 3950) + "…";

  return new EmbedBuilder()
    .setTitle("Change history")
    .setDescription(`<@${userId}> · \`${userId}\`${description}`)
    .setColor(Colors.Blue)
    .setFooter({text: `Showing the latest ${changes.length} change(s)`});
}

function describe(change: UserChange, guildId: Snowflake): string {
  const when = `<t:${change.ChangedAt.getTime() / 1000}:f>`;
  const text = (value?: string | null) => !value ? "*none*" : `\`${value.replace('`', '\`')}\``;
  const link = (label: string, url?: string | null) => !url ? "*none*" : `[${label}](${url})`;

  switch (change.Kind) {
    case "username":
      return `${when} · **Username** ${text(change.OldValue)} → ${text(change.NewValue)}`;
    case "displayname":
      return `${when} · **Display name** ${text(change.OldValue)} → ${text(change.NewValue)}`;
    case "nickname":
      return `${when} · **Nickname** ${text(change.OldValue)} → ${text(change.NewValue)}`;
    case "avatar":
      return `${when} · **Avatar** ${link("old", AvatarUrls.user(change.UserId, change.OldValue))} → ${link("new", AvatarUrls.user(change.UserId, change.NewValue))}`;
    case "server_avatar":
      return `${when} · **Server avatar** ${link("old", AvatarUrls.guild(guildId, change.UserId, change.OldValue))} → ${link("new", AvatarUrls.guild(guildId, change.UserId, change.NewValue))}`;
    default:
      return `${when} · ${change.Kind}`;
  }
}