"""Everything that can be worn or held, read from the cosmetics menu of the game and its weapon folder."""
import glob
from unity import *
RW='Gameplay/WeaponsPrefabs/Resources/RandomWeapons/'
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
# the menu calls these "Perceptive" and "Gucci" (left over from copying a button), so their pictures name them
NAMES=dict(T_BeerHat_00='Beer Hat',T_Blood_01='Blood',T_BucketHat_00='Bucket Hat',T_Clown_00='Clown',T_Devil_00='Devil',T_EGirl_01='E-Girl',T_FutureGoggles_00='Future Goggles',T_HeadBand_00='Blue Headband',T_HeadBandRed_00='Red Headband',T_Knight_00='Knight',
 T_RedLibertySpikes_01='Red Liberty Spikes',T_GreenLibertySpikes_01='Green Liberty Spikes',T_MonkHair_00='Monk Hair',T_Morve_01='Morve',T_Posh_00='Posh',T_PunkGoggles_00='Punk Goggles',T_StraftekShades_00='Straftek Shades',T_SunHat_00='Sun Hat',T_GucciCap_icon='Gucci Cap',
 astronaut='Astronaut',LaurelWreath_Icon='Laurel Wreath',moto='Moto Helmet',Toque='Toque',TV='TV',T_icon_Ashraff='Ashraff',T_icon_Mina='Mina',T_icon_Teo='Teo',T_icon_Arlend='Arlend',T_icon_Amir='Amir',T_icon_LeeChong='Lee Chong',T_icon_Cinderella='Cinderella',T_icon_Tymmus='Tymmus',T_icon_Holfred='Holfred',T_icon_Ivano='Ivano',T_icon_Jeanine='Jeanine')
NAMES['3dglasses']='3D Glasses'
FIX=dict(HorribleTete='Horrible Tete',BunnyRider='Bunny Rider',MoundsDweller='Mounds Dweller',NoChill='No Chill',SouthDocks='South Docks',StrawBoy='Straw Boy')
# the game gives outfits a picture and no name; these follow the file names
S='Character/Cosmetics/Suits/'; J=S+'JambonBeurre-suits/'
SUITS=['Jumpsuit','Sportit','Suit','Armor','Mbabane','Race','Sewer Guy','Swiss Guard','Track Suit','Vietnam','Garage','Neon 1','Neon 3','Neon 2','Silver','Football','Costume Shirt','Lee Chong','Mami','McDo','Pirate','Holfred','Drago','Theo','Chef','Costume','Ouvrier','Blanche','Marseille']

def cosmetics():
    t=load('Scenes/MainMenu/MainMenu.unity'); src=next(k for k,x in G.items() if x.endswith('GamePrefabs/HatInstance.prefab')); out=[]
    for c,b,s in t.values():
        if c!=1001 or src not in b: continue
        d={m[1]:(G.get(m[3],m[3]) if m[3] else m[2]) for m in re.finditer(r'propertyPath: ([\w.\[\]]+)\n      value: ?(.*)\n      objectReference: \{fileID: -?\d+(?:, guid: (\w+))?',b)}
        kind='smoke' if d.get('isCig')=='1' else 'suit' if d.get('isHat')=='0' else 'hat'
        out.append(dict(kind=kind,order=int(d.get('m_RootOrder') or 0),icon=d.get('sprite'),prefab=d.get('hat'),name=(d.get('cosmeticName') or '').strip(" '")))
    return sorted(out,key=lambda d:(d['kind'],d['order']))
def suit_materials():
    """Materials in the order of the outfit buttons."""
    for p in ('Scenes/MainMenu/MainMenu.unity',):
        for c,b,s in load(p).values():
            m=re.search(r'\n  mats:\n((?:  - .*\n)+)',b)
            if c==114 and m:
                r=[G.get(x) for x in re.findall(r'guid: (\w+)',m[1])]
                if len(r)>=29: return r
def everything():
    items=[];suits=[]; C=cosmetics(); M=suit_materials()
    for d in C:
        if d['kind']=='suit': suits.append(dict(id=slug(SUITS[d['order']]),name=SUITS[d['order']],mat=M[d['order']],icon=d['icon'])); continue
        if d['name']=='No Hat': continue
        key=os.path.basename(d['icon']).rsplit('.',1)[0]; n=NAMES.get(key,FIX.get(d['name'],d['name']))
        items.append(dict(id='hat-'+slug(n) if d['kind']=='hat' else slug(n),kind=d['kind'],name=n,prefab=d['prefab'],icon=d['icon']))
    for p in sorted(glob.glob(A+RW+'*.prefab')):
        p=p.replace('\\','/')[len(A):]; t=''.join(x[1] for x in load(p).values()); n=re.search(r'weaponName: (.*)',t)[1].strip()
        items.append(dict(id='gun-'+slug(n),kind='weapon',name=n,prefab=p,both='requireBothHands: 1' in t))
    return items,suits
if __name__=='__main__':
    i,s=everything(); ids=[x['id'] for x in i]; print(len(i),len(s),{k:sum(x['kind']==k for x in i) for k in('hat','smoke','weapon')},[x for x in ids if ids.count(x)>1])
    for x in i+s:
        for k in('icon','prefab','mat'):
            if k in x and (not x[k] or not os.path.exists(A+x[k])): print('no',k,x)
    for x in s: print(x)
