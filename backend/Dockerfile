# Use a lightweight Node.js image
FROM node:20-alpine

# Set the working directory
WORKDIR /app

# Copy dependency manifests
COPY package*.json ./

# Install dependencies (since we removed sqlite3, this has no native build requirements!)
RUN npm install

# Copy the rest of the application files
COPY . .

# Expose ports (5000 for local/standard dev, 7860 is the default port for Hugging Face Spaces)
EXPOSE 5000
EXPOSE 7860

# Start the server
CMD ["node", "server.js"]
