import {
  type ChatInputCommandInteraction,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextChannel,
  ChannelType
} from "discord.js";
import {type LogKind, setLogChannel} from "../../database/loggingDatabase.js";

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
          {name: "Messages: edits and deletes", value: "Messages"},
          {name: "Messages: edits only", value: "Edits"},
          {name: "Messages: deletes only", value: "Deleted"},
          {name: "Users: all changes", value: "Users"},
          {name: "Users: username / display name / nickname", value: "Usernames"},
          {name: "Users: avatars (global and server)", value: "Avatars"},
          {name: "Members joining and leaving", value: "JoinLeave"}
        ])
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Log channel (leave empty to reset to the default)')
        .addChannelTypes(ChannelType.GuildText)
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild()) {
      return await interaction.reply({content: "This command can only be used inside a server.", flags: MessageFlags.Ephemeral});
    }

    await interaction.deferReply({flags: MessageFlags.Ephemeral});

    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return await interaction.editReply("You need **Manage Server** to configure logs.");
    }

    const type = interaction.options.getString('type', true);
    const typeSwitch = (type: LogKind): [LogKind, string] => {
      let msg: string;
      switch (type) {
        case "Edits":
          return ["Edits", "Message edit"];
        case "Deletes":
          return ["Deletes", "Message delete"];
        case "Users":
          return ["Users", "User change"];
        case "Usernames":
          return ["Usernames", "Username change"];
        case "Avatars":
          return ["Avatars", "Avatar change"];
        case "JoinLeave":
          return ["JoinLeave", "Join/leave"];
        default:
          return ["Messages", "Message"];
      }
    }
    const [kind, label] = typeSwitch(type as LogKind);

    let target: TextChannel | null = null;

    const option = interaction.options.getChannel("channel");
    if (option) {
      target = option as TextChannel;
      if (!target || target.guildId != interaction.guildId)
      {
        return await interaction.editReply("Choose a text channel in this server.");
      }
    }

    setLogChannel(interaction.guildId, kind, target?.id);

    await interaction.editReply(target
      ? `${label} logs will be sent to ${target}.`
      : `${label} logs reset: they will use the group default, or the \`/modconfig\` log channel if none is set.`);
  }
}