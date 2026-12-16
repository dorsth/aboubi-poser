using System.Buffers.Binary;using System.Text;
// ufs list | ufs get <outdir> <regex> | ufs cut <node> <offset> <size> <outfile>
var f=new FileStream(@"C:\Program Files (x86)\Steam\steamapps\common\STRAFTAT\STRAFTAT_Data\data.unity3d",FileMode.Open,FileAccess.Read,FileShare.ReadWrite);
var r=new BinaryReader(f);
string Z(){var s=new StringBuilder();byte b;while((b=r.ReadByte())!=0)s.Append((char)b);return s.ToString();}
uint U4()=>BinaryPrimitives.ReadUInt32BigEndian(r.ReadBytes(4));long I8()=>BinaryPrimitives.ReadInt64BigEndian(r.ReadBytes(8));
Z();U4();Z();Z();long size=I8();int cs=(int)U4(),us=(int)U4();uint fl=U4();
f.Position=(f.Position+15)&~15L;
var info=Lz.Dec(r.ReadBytes(cs),us);if((fl&0x200)!=0)f.Position=(f.Position+15)&~15L;long data=f.Position;
int p=16;uint G4(){var v=BinaryPrimitives.ReadUInt32BigEndian(info.AsSpan(p));p+=4;return v;}long G8(){var v=BinaryPrimitives.ReadInt64BigEndian(info.AsSpan(p));p+=8;return v;}
int n=(int)G4();var B=new (long c,long u,int cs,int us,int fl)[n];long c=data,u=0;
for(int i=0;i<n;i++){int us1=(int)G4(),cs1=(int)G4();int k=BinaryPrimitives.ReadUInt16BigEndian(info.AsSpan(p));p+=2;B[i]=(c,u,cs1,us1,k);c+=cs1;u+=us1;}
int m=(int)G4();var N=new List<(long o,long s,string n)>();for(int i=0;i<m;i++){long o=G8(),s=G8();G4();int q=p;while(info[p]!=0)p++;N.Add((o,s,Encoding.UTF8.GetString(info,q,p-q)));p++;}
void Copy(long o,long s,Stream w){int i=Array.BinarySearch(B.Select(b=>b.u).ToArray(),o);if(i<0)i=~i-1;while(s>0){var b=B[i++];f.Position=b.c;var x=r.ReadBytes(b.cs);if((b.fl&63)!=0)x=Lz.Dec(x,b.us);int a=(int)Math.Max(0,o-b.u);int l=(int)Math.Min(s,b.us-a);w.Write(x,a,l);s-=l;o+=l;}}
if(args[0]=="list")foreach(var x in N)Console.WriteLine(x.s+" "+x.n);
else if(args[0]=="get"){var re=new System.Text.RegularExpressions.Regex(args[2]);foreach(var x in N)if(re.IsMatch(x.n)){var t=Path.Combine(args[1],x.n.Replace('/','_'));using var w=File.Create(t);Copy(x.o,x.s,w);}}
else{var x=N.First(z=>z.n==args[1]);using var w=File.Create(args[4]);Copy(x.o+long.Parse(args[2]),long.Parse(args[3]),w);}
static class Lz{public static unsafe byte[] Dec(byte[] s,int n){var d=new byte[n];fixed(byte* S=s,D=d){byte* i=S,e=S+s.Length,o=D;while(i<e){int t=*i++,l=t>>4;if(l==15){int b;do{b=*i++;l+=b;}while(b==255);}Buffer.MemoryCopy(i,o,n-(o-D),l);i+=l;o+=l;if(i>=e)break;int off=i[0]|i[1]<<8;i+=2;l=t&15;if(l==15){int b;do{b=*i++;l+=b;}while(b==255);}l+=4;byte* q=o-off;while(l-->0)*o++=*q++;}}return d;}}
