# run.sh <script> <args> : build and show only what matters
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P "$@" 2>&1 | grep -vE "^(Fra:|Saved:|Time:|INFO|Info:|$|Blender 5|\s*$|[0-9:]+.*(INFO|render))|Deprecation" | tail -40
