import {Collection, Events, type Interaction, MessageFlags} from 'discord.js';

export default {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction) {

    if (interaction.isAutocomplete()) {
      try {
        const command = interaction.client.commands.get(interaction.commandName);
        await command?.autocomplete?.(interaction);
      } catch (error) {
        console.error(`Autocomplete failed for ${interaction.commandName}:`, error);
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands.get(interaction.commandName);

    if (!command) {
      console.error(`No command matching ${interaction.commandName} was found.`);
      return;
    }

    const { cooldowns } = interaction.client;
    const cooldownAmount = (command.cooldown ?? 0) * 1_000;
    const userId = interaction.user.id;
    const now = Date.now();
    let timestamps: Collection<string, number> | undefined;

    if (cooldownAmount > 0) {
      timestamps = cooldowns.get(command.data.name);
      if (!timestamps) {
        timestamps = new Collection<string, number>();
        cooldowns.set(command.data.name, timestamps);
      }

      const lastUsed = timestamps.get(userId);
      if (lastUsed !== undefined) {
        const expirationTime = lastUsed + cooldownAmount;

        if (now < expirationTime) {
          const expiredTimestamp = Math.round(expirationTime / 1_000);
          return interaction.reply({
            content: `Please wait, you are on a cooldown for \`${command.data.name}\`. You can use it again <t:${expiredTimestamp}:R>.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      const activeTimestamps = timestamps;
      activeTimestamps.set(userId, now);
      setTimeout(() => {
        if (activeTimestamps.get(userId) === now) activeTimestamps.delete(userId);
      }, cooldownAmount);
    }

    try {
      await command.execute(interaction);
    } catch (error) {
      console.error(error);

      if (timestamps?.get(userId) === now) timestamps.delete(userId);

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({
          content: 'There was an error while executing this command!',
          flags: MessageFlags.Ephemeral,
        });
      } else {
        await interaction.reply({
          content: 'There was an error while executing this command!',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};