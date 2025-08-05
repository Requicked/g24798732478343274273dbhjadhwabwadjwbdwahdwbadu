import { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } from "discord.js";
import { Octokit } from "@octokit/rest";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

// Register slash command
const commands = [
  new SlashCommandBuilder()
    .setName("whitelist")
    .setDescription("Whitelist your Roblox username")
    .addStringOption(option =>
      option.setName("username")
        .setDescription("Your Roblox username")
        .setRequired(true)
    )
].map(command => command.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log("Registering slash commands...");
    await rest.put(
      Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
      { body: commands },
    );
    console.log("Slash commands registered!");
  } catch (error) {
    console.error(error);
  }
})();

// Listen for interaction
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === "whitelist") {
    const robloxUsername = interaction.options.getString("username");
    const discordId = interaction.user.id;

    await interaction.deferReply({ ephemeral: true });

    try {
      // 1. Get the current whitelist file from GitHub
      const { data: fileData } = await octokit.repos.getContent({
        owner: process.env.GITHUB_REPO.split("/")[0],
        repo: process.env.GITHUB_REPO.split("/")[1],
        path: process.env.GITHUB_FILE,
      });

      const fileContent = Buffer.from(fileData.content, "base64").toString();
      let whitelist = JSON.parse(fileContent || "[]");

      // 2. Check if user is already whitelisted
      const exists = whitelist.some(entry => entry.discordId === discordId);
      if (exists) {
        await interaction.editReply("❌ You are already whitelisted!");
        return;
      }

      // 3. Add new whitelist entry
      whitelist.push({ discordId, robloxUsername });

      // 4. Commit the update to GitHub
      const updatedContent = Buffer.from(JSON.stringify(whitelist, null, 2)).toString("base64");

      await octokit.repos.createOrUpdateFileContents({
        owner: process.env.GITHUB_REPO.split("/")[0],
        repo: process.env.GITHUB_REPO.split("/")[1],
        path: process.env.GITHUB_FILE,
        message: `Whitelist ${robloxUsername} (${discordId})`,
        content: updatedContent,
        sha: fileData.sha, // Required for updates
      });

      await interaction.editReply(`✅ Successfully whitelisted **${robloxUsername}**!`);
    } catch (err) {
      console.error(err);
      await interaction.editReply("❌ Failed to whitelist. Please contact an admin.");
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
