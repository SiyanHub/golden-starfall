uniform sampler2D field, b0, b1, b2, b3, b4, skyMap, lettering;
uniform float time, heading, exposure;
uniform vec2 size;
in vec2 uv;
out vec4 color;

float grain(vec2 p){
    return fract(52.982*fract(dot(p, vec2(.06711,.00584))));
}
float bell(float v) {return exp(-v*v);}
float maskAt(vec2 pos){
    if (pos.x<0.||pos.x>=160.||pos.y<0.||pos.y>=160.) return 0.;
    return texture(lettering,pos/160.).r;
}
vec3 typeSet(vec3 base,float ratio) {
    float a = heading*smoothstep(13.52,14.93,time);
    if (a<.001) return base;
    vec2 st = vec2(uv.x,1.-uv.y) * vec2(450.*ratio,450.);
    float portrait = ratio<1.26 ? 1. : 0.;
    float scale = mix(min(1.,ratio*.636),min(.634,ratio*1.41),portrait);
    vec2 origin = mix(vec2(450.*ratio*.046,94.),vec2(225.*ratio-80.*scale,21.),portrait);
    vec2 p = (st-origin)/scale;
    p.y -= 8.*(1.-a);
    float m = (p.y<141.) ? maskAt(p) : .0;
    float sweep = sin(p.x*.065+p.y*.024+time*1.27)+.5*sin(p.y*.124+p.x*.041-time);
    vec3 ink = mix(vec3(.87,.64,.32),vec3(1.,.988,.90),.55+.28*sweep);
    float gleam = bell((p.x+.34*p.y-mod(time*46.-620.,356.))/17.);
    ink += gleam*vec3(.21,.24,.41);
    if (p.y>118.) ink = vec3(.90,.891,.88);
    if (portrait<.5) {
        vec2 foot = st-vec2(origin.x,416.);
        float caption = maskAt(foot/scale+vec2(0.,148.))*step(0.,foot.y);
        if (caption>0.) { m=caption*(.47-portrait*.64);ink=vec3(.94,.80,.66); }
    }
    base += a*vec3(.06,.039,.012)*bell((p.x-77.)/93.)*bell((p.y-59.)/50.);
    return mix(base,ink,a*m);
}
void main() {
    float ratio = size.x/size.y;
    vec2 p = (uv-.5)*vec2(min(1.05,ratio*.51),.92);
    vec2 off = vec2(.019*sin(time*.107),.018*cos(time*.18));
    vec3 sky = texture(skyMap,.5+p+off).rgb;
    float flash = bell((time-8.026)/.239);
    float first = bell((time-1.17)/.16);
    vec2 center=(uv-.5)*vec2(ratio,1.);
    sky += vec3(.34,.235,.115)*flash*exp(-4.15*dot(center,center));
    sky += vec3(.17,.14,.11)*first*exp(-6.*dot(center,center));
    vec3 c = texture(field,uv).rgb * 1.54;
    vec3 halo = .41*texture(b0,uv).rgb + .36*texture(b1,uv).rgb
              + .31*texture(b2,uv).rgb + .39*texture(b3,uv).rgb
              + .46*texture(b4,uv).rgb;
    c = (c+halo)*exposure;
    // Keep the coloured penumbra of each star before its centre clips to white.
    vec3 film = 1.-exp(-max(c,vec3(0.))/(1.+.078*c));
    film = pow(film,vec3(.845));
    film += sky*(.72+.28*smoothstep(.12,1.6,time));
    film *= 1.-.26*dot(p,p);
    film = typeSet(film,ratio);
    film += (grain(gl_FragCoord.xy)-.5)*.007;
    color = vec4(film,1.);
}