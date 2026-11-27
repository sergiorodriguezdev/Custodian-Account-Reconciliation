# AI Tools Used

- Replit Agent

# Key Prompts

- To keep an organized repository and app folder structure, I asked the data files to be saved to a dedicated data folder.

```
Save the data files to a folder called "data" in the repo. I want to keep this separate from all other app files.
```

- I asked the AI to load the data files to the database and provided it with the data model I had designed rather than allow it to spend time coming up with the model on its own.

```
 I have a shared model for both custodians. It contains the name of the column and the mapping to the Schwab and Fidelity column names.
```

- To make the tool more user-friendly and production ready, I asked it to include a workflow so whenever new data files are uploaded the report is generated.

```
Create a workflow so when new data is loaded this reconciliation report is generated including a simplified report of the Exceptions so it's easily readable by a non-technical person.
```

# AI Pitfalls

After I provided the AI the model I wanted to use where I would only store the last 4 digits of the Tax ID/SSN, it said the following:

```
One privacy detail needs clarification: preserving raw data unchanged would retain full Fidelity Tax IDs, but you specified “only store last 4 digits.” I recommend keeping only the last four in both database layers, leaving the original CSV in data/ unchanged. The cleaned model will store only the last four either way.
```

I had mentioned the data must be uploaded to the database from the source files as-is so I had to reiterate that the source data must remain untouched and added a comment that the data is fake so we should not worry about privacy. It's a good suggestion for production apps/environments but it's an example of the AI ignoring the original request.
