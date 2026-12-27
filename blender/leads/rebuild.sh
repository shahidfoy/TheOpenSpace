# rebuild.sh <toma|sena> <base>: a quick draft in public/characters
cd "$(dirname "$0")"; bash run.sh $1.py -- draft | grep -E "Error|HAIR |line|LEGS"; node vrm.mjs $1 $2 ${1^} ../../public/characters/$1.vrm
