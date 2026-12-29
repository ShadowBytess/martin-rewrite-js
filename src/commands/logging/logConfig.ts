import {
  type ChatInputCommandInteraction, Colors, EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder
} from "discord.js";
import {getLogChannels, type LogKind} from "../../database/loggingDatabase.js";

export default {
  data: new SlashCommandBuilder()
    .setName('logconfig')
    .setDescription('Choose where message and user-change logs are sent')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(option =>
      option
        .setName('type')
        .setDescription('Which logs to configure')
        .setRequired(true)
        .addChoices([
          {name: "Messages: edits and deletes", value: "messages"},
          {name: "Messages: edits only", value: "edits"},
          {name: "Messages: deletes only", value: "deletes"},
          {name: "Users: all changes", value: "users"},
          {name: "Users: username / display name / nickname", value: "usernames"},
          {name: "Users: avatars (global and server)", value: "avatars"},
          {name: "Members joining and leaving", value: "joinleave"}
        ])
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Log channel (leave empty to reset to the default)')
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild()) {
      return await interaction.reply({content: "This command can only be used inside a server.", flags: MessageFlags.Ephemeral})
    }

    await interaction.deferReply({flags: MessageFlags.Ephemeral});

    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return await interaction.editReply("You need **Manage Server** to view log settings.")
    }

    const set = getLogChannels(interaction.guildId);
    // const fallback = modGetLogChannel(interaction.guildId);
    function row(label: string, kind: LogKind, parent?: LogKind) {
      if (set.has(kind)) return `**${label}:** <#${set.get(kind)}>`;
      if (parent && set.has(parent)) return `**${label}:** <#${set.get(parent)}> *(group default)*`;
    }

    const text = [
      row("Message edits", "Edits", "Messages"),
      row("Message deletes", "Deletes", "Messages"),
      row("Username / nickname changes", "Usernames", "Users"),
      row("Avatar changes", "Avatars", "Users"),
      set.has("JoinLeave") ? `**Joins / leaves:** <#${set.get("JoinLeave")}>` : "**Joins / leaves:** *not logged (set with /logconfig)*"
    ].join("\n");

    await interaction.editReply({embeds: [
      new EmbedBuilder()
        .setTitle("Log channels")
        .setDescription(text)
        .setColor(Colors.Blue)
        .setFooter({text: "Change with /logconfig"})
    ]});
  }
}