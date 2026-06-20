import kagglehub
import os
import shutil

print("Downloading dataset...")
path = kagglehub.dataset_download("shudhanshusingh/az-medicine-dataset-of-india")
print("Path to dataset files:", path)

# Find the csv file inside the path
for root, dirs, files in os.walk(path):
    for file in files:
        if file.endswith(".csv"):
            source = os.path.join(root, file)
            dest = os.path.join(os.getcwd(), "kaggle_medicines.csv")
            shutil.copy2(source, dest)
            print(f"Copied {file} to {dest}")
