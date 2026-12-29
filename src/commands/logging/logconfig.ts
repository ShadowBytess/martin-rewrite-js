import {PermissionFlagsBits, SlashCommandBuilder} from "discord.js";

/*export default*/ {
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
    )
}