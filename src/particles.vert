// Coordinates are in world units, projected onto a 450-unit-high composition.
uniform float time, density, orbit, pitch, zoom, heading;
uniform vec2 size;
uniform vec3 camera;
uniform int group;
out vec3 light;
out float shape;
out float spin;

const float TAU = 6.28318530718;
const vec3 ivory = vec3(1.0, 0.93, 0.81);
const vec3 gold = vec3(1.0, 0.71, 0.245);
const vec3 silver = vec3(0.96, 0.945, 1.0);
const vec3 ice = vec3(0.235, 0.64, 1.0);
const vec3 mint = vec3(0.31, 0.91, 1.0);
const vec3 rose = vec3(1.0, 0.40, 0.78);
const vec3 lemon = vec3(1.0, 0.83, 0.31);

float h(int n) {
    uint b = uint(n) * 747796405u + 2891336453u;
    b = ((b >> ((b >> 28u) + 4u)) ^ b) * 277803737u;
    return float((b >> 22u) ^ b) * (1.0 / 4294967296.0);
}
float sq(float x) {return x*x;}
float bell(float x) {return exp(-x*x);}
float ease(float a, float b) {return smoothstep(a, b, time);}
float sat(float v) {return clamp(v, 0., 1.);}
vec2 turn(vec2 v, float a) {
    float c = cos(a), s = sin(a);
    return mat2(c,s,-s,c)*v;
}
vec3 polar(float r,float a,float y) {
    return vec3(r*cos(a),y,r*sin(a));
}
vec3 pastel(float x) {
    if (x < 0.34) return silver;
    if (x < 0.61) return rose;
    if (x < 0.82) return lemon;
    if (x < 0.95) return mint;
    return vec3(.64,.54,1.);
}
float twinkle(float phase, float speed) {
    float a = time * speed + phase*TAU;
    float s = 0.5 + 0.5 * sin(a*1.87 + 5.*sin(phase*16.));
    return 0.63 + 0.29*sin(a) + 1.20*sq(sq(sq(s)));
}

float ratio, focal, azimuth, tilt, fitScale, title, vertical, power, shift;
vec2 offset;
int id;
vec4 u,v;
vec3 g;

void project(vec2 p, float diameter, vec3 emission, float sprite) {
    if (group==OPENING && ratio<1.26) {
        float f = min(1.,ratio*.85);
        p *= f;
        diameter *= pow(f,.80);
    }
    float px = diameter * size.y / 450.;
    float actual = clamp(px,1.65,255.);
    vec2 ndc = p / vec2(225.*ratio,225.);
    if(max(emission.r, max(emission.g,emission.b)) <= 0.00003 ||
       any(greaterThan(abs(ndc),vec2(1.) + actual/size))) return;
    gl_Position = vec4(ndc,0.,1.);
    gl_PointSize = actual;
    shape = sprite;
    float energy = min(1.,sq(px / actual));
    light = max(vec3(0.), emission) * energy;
}
vec3 view(vec3 p) {
    p.xz = turn(p.xz,azimuth);
    // On tall screens lengthen the trunk between whorls, leaving the orbits round.
    float extra = .35*(1.-smoothstep(.42,.70,ratio))*ease(8.10,8.9);
    p.y += (clamp(p.y,18.,328.)-145.)*extra;
    p.y -= camera.x;
    p.yz = turn(p.yz,tilt);
    float k = focal / max(1.,camera.y - p.z);
    return vec3(p.xy*k + offset,k);
}
void point(vec3 p, float diameter, vec3 emission, float sprite) {
    vec3 s = view(p);
    if (s.z >= 9.) return;
    float k = max(s.z, .35*fitScale);
    float fade = 1.-smoothstep(5.5,8.8,k);
    if (group==WAVE || group==SPIRAL) {
        float lift = vertical*(.68+1.15*(1.-fitScale));
        fade *= (1.-ease(3.1+lift,4.13+lift)+ease(8.26,8.68));
    }
    float scale = k<1.?pow(k,0.76):min(pow(k,0.75),4.);
    project(s.xy,diameter*scale,emission*fade*min(1.,k+0.29),sprite);
}

// Sparse, gently drifting stars. Only a few close ones are out of focus.
void sky() {
    vec2 p = (u.xy-.5)*vec2(1100.,540.);
    p.y += 1.7*sin(time*.28 + v.y*TAU) - camera.x*.046*v.z;
    p.x += 4.*sin(time*.16 + v.x*TAU) + orbit*9.*v.z;
    p.x = mod(p.x+550.,1100.)-550.;
    float bright = pow(u.z,8.);
    float r = .84+bright*3.65;
    vec3 col = mix(pastel(v.x),ivory,v.y);
    col *= (.19+.77*u.w)*(.54+.46*twinkle(v.w,.65+v.x));
    if (id < 42) {
        r = 3.7+8.*u.z;
        col *= .39;
    }
    project(p,r,col * (.46+.34*ease(.4,1.)),0.);
}

// Three revolving comet paths fold into the expanding disc.
void opening() {
    int ring = id%3;
    float s = ease(.00,.78), f = ease(.69,1.39);
    float e = smoothstep(.6,1.48,time + .055*g.x);
    float phi = u.x*TAU + time*(.56+float(ring)*.16);
    float knots = pow(.5+.5*cos(13.*phi-8.*time+float(ring)),28.);
    float spread = (1.-.82*s)*(1.8+4.*v.w)*(1.+.8*knots);
    float r = (256.-116.*s)*(1.-e) + 4.;
    float a = ring==0 ? .60 : (ring==1 ? -.50 : 1.10);
    float b = ring==0 ? 1.04 : (ring==1 ? 1.17 : 1.23);
    vec3 p = vec3((r+g.x*spread)*cos(phi), (r+g.y*spread)*sin(phi), g.z*spread);
    p.yz = turn(p.yz,b+ (ring==0 ? -.96 : (ring==1?.32:.07))*s);
    p.xy = turn(p.xy,a+time*.94);
    p.xz = turn(p.xz,.18*s+.04);
    p.xy *= 710./(780.-p.z);
    p.y += 43.*s - 76.*f;
    float lum = .82 + .53*s;
    float w = .65+1.23*sq(u.w);
    vec3 col = mix(pastel(u.z), ivory, .85);
    if (id<5250) {
        p.xy = g.xy*(27.-15.*s)*(1.-e) + vec2(0.,43.*s-76.*f);
        col = mix(gold,ivory,.52);
        lum *= .74 + s;
    } else if (id<8800) {
        p.xy += 23.*g.xz;
        lum *= .4;
    }
    if (id<2) {
        project(vec2(0.,43.*s-76.*f),id==0?83.:158.,
                ivory*(.34+3.1*s)*(1.-e),id==0?1.:2.);
    } else if (id>8800 && u.y<.016) {
        project(p.xy, 12.+18.*s,ivory*lum*knots*(1.-e),1.);
    } else {
        project(p.xy,w,col*power*lum*(.48+2.35*knots)*(1.-e),0.);
    }
}

void spiral() {
    bool blue = id%2==0;
    bool diffuse = u.x<.29;
    float radius = sqrt(u.y)*300.;
    float winding = .0120*radius + .46*log(1.+radius*.067);
    float phi = float(id%4)*TAU*.25+winding - time*.50 + .14*sin(time*1.35+radius*.014)
        + g.x*(diffuse ? 1.5 : .28+.11*u.y);
    radius += g.y*(diffuse?26.:7.);
    float y = (g.z*(1.2+u.x*2.) + 1.5*sin(radius*.064+time*1.3))
            + 1.4*sin(phi*2.+radius*.09-time*.8);
    float build = smoothstep(.41,1.68,time - radius*.0019);
    vec3 p = polar(radius,phi,y);
    vec3 col = blue?mix(vec3(.075,.37,.98),mint,.67*v.x)
                   :mix(vec3(1.,.54,.115),vec3(1.,.94,.68),v.x);
    col = mix(col,ivory,.34*sq(v.w));
    float bright = (.24+.90*v.w)*(.50 + .50*twinkle(v.x,1.+u.z*2.));
    bright *= 1.-smoothstep(142.,307.,radius);
    float diam = .96+1.46*sq(u.w)+.45*v.z;
    if(diffuse) {
        diam *= .81;
        bright *= .49;
    }
    if (v.y < .024) {
        diam *= 1.51;
        bright *= 1.35;
    }
    point(p,diam,col * bright * build * power*.69,0.);
}

// Pulses are a cloud of motes with a narrow leading edge, not a solid band.
void wave() {
    float first = time - 1.02;
    float t = mod(first,2.04);
    if (first < 0.) return;
    float radius = 17.+t*219.;
    float band = mix(.95,16.,sq(u.z));
    float r = radius + g.z*band - sq(v.z)*19.;
    float phi = u.x*TAU + time*.15;
    vec3 p = polar(r,phi, g.y*band*.19+1.1);
    vec3 col = mix(vec3(.58,.86,1.),vec3(1.,.86,.51),v.x);
    float intensity = smoothstep(0.,.26,t)*(1.-smoothstep(1.35,2.065,t));
    float bright = (.21+.67*u.w) * intensity;
    point(p,1.4+1.6*v.y,col * bright * power,0.);
}

void stem() {
    float t = ease(1.55,2.24);
    float y = u.y*43.*t;
    float r = (.94+.41*g.x)*(14.7-.131*y)+.52*sin(y*.24+time);
    vec3 p = polar(r,u.x*TAU+time*.61,y);
    float rim = exp(-65.*(1.-u.y));
    vec3 col = mix(gold,ivory,.78*rim+.35*v.w);
    point(p,.79+.65*u.z,col * power * (.31+1.42*rim)*t*(1.-.46*ease(2.8,3.8)),0.);
}

// Eleven whorls. Every filament, veil of dust and flare is evaluated on the
// same swept branch, so the tips stay pinned to the moving tree.
void bough(bool star) {
    int branch = id % 176;
    int layer = branch/16;
    int slot = branch%16;
    float l = float(layer);
    float n = h(branch+7528), m = h(branch+347), j = h(branch+7812);
    float height = 40.+25.25*l;
    float span = 182.*pow(1.-l*.088,1.09);
    float base = TAU*(float(slot)/16.+.019*(n-.5)) + 2.40*l + .15*sin(l*2.);
    float speed = .255*time + .033*l + .026*sin(time*.92 - .46*l);
    float reach = (.93+.1*m) * span;
    float s = star ? (id>=352?.42+.41*h(id+354):1.) : pow(u.x,.77);
    float birth = 2.09 + .456*l + .12*j;
    float age = time - birth;
    float exist = smoothstep(.02,.31,age - s*.44 - (star?.03:.0));
    if(exist<=0.) return;

    float fan = .5+.5*(span/182.);
    float progress = smoothstep(.00,1.18,age);
    float curve = (1.43 + .76*(n-.5))*(1.-s);
    float angle = base + speed - curve - 2.4*sq(1.-progress);
    float curl = (.91+.35*j)*fan*mix(.72,1.12,fan);
    float y = height + curl*(36.*s*s*s-13.*s+1.) + (m-.5)*12.*fan
            + 3.*s*sin(base*3.+.48*time+.61*l)*fan;
    float r = reach*(.041+.959*s);
    y += (1.-progress)*(31.*fan*s + 6.) - 3.*(1.-s)*sin(TAU*s);
    r *= .50 + .50*progress;

    if (star) {
        float flicker = twinkle(m,2.25+1.87*j);
        float strength = (.59 + .41*flicker) * (.39 + .59*h(branch+7475));
        float diameter = (12.5+15.5*h(branch+885))*(.77+.20*flicker)*(.74+.26*fan);
        if (h(branch+489)<.19) diameter *= .45;
        if (l>6. && slot%2==0) diameter *= .6;
        vec3 col = mix(pastel(h(branch+684)),ivory,.19);
        vec3 p = polar(r,angle,y);
        float front = smoothstep(-.91,.48,sin(angle+azimuth));
        spin = .10*time*(.34+j) + m*1.25;
        if (id>=352) {
            if (h(id+4017)<.49) {
                float pulse = .3+.7*sq(.5+.5*sin(time*3.8+2.*float(id)));
                point(p,diameter*.72,col*(.42+1.25*pulse)*exist*front,1.);
            }
        } else if (id<176) {
            point(p,diameter,col * (1.08+1.86*strength)*exist*(.34+.66*front),1.);
        } else if(h(branch+506)<.35) {
            point(p,diameter*4.99,col*strength*exist*(.06+.46*front),2.);
        }
        return;
    }

    // Two finer side filaments peel off the main branch then reunite at its tip.
    float strand = v.z<.12?1.:(v.z<.23?-1.:0.);
    float blur = v.z<.58?.30:(v.z<.84?1.40:5.7);
    float width = (.52+.54*fan) * (.80+.25*s) * blur;
    float opening = sin(s*3.14159);
    angle += strand*(.10+.043*m)*opening;
    r += g.x*width + strand*3.*fan*opening;
    y += g.y*width + strand*(2.7+3.3*j)*opening*fan;
    vec3 p = polar(r,angle,y);
    p.z += g.z*width;
    float front = smoothstep(-.96,.68,sin(angle+azimuth));
    vec3 col = mix(vec3(1.,.885,.946),ivory,n);
    col = mix(col,pastel(h(branch+684)), .08 + s*s*.21);
    float size1 = 1.06+1.16*sq(u.w)+.29*sq(s);
    float lum = (.24+.44*sq(u.z))*(.61+.39*twinkle(v.y,1.5+u.w*2.6));
    lum *= (.57+.43*s)*(.54+.46*front) * (.39+.61*fan);
    if (v.z>.84) lum*=.49;
    if (v.z<.58) lum*=1.31;
    lum *= mix(.98,.37,smoothstep(3.,10.2,l));
    if (v.w<.014) {size1*=1.47;lum*=2.14;}
    point(p,size1,col * lum * exist * power,0.);
}

void frost() {
    float y = 32.+u.y*276.;
    float height = (y-32.)/276.;
    float width = 4.+(1.-height)*143.;
    float r = width*(.11+.92*pow(u.x,1.25));
    float angle = v.x*TAU+y*.022+time*.36;
    float a = smoothstep(.0,.60,time-(2.14+4.96*height+u.x*.28));
    float sparkle = .39+.72*twinkle(u.z,1.44+v.y*2.7);
    float diam = .68+1.35*v.w;
    vec3 col = mix(ivory,pastel(u.w),.33);
    if (v.z < .032) {
        diam *= 2.16;
        sparkle *= 2.6;
    }
    float lum = (.23+.40*v.y)*(.53+.47*u.x);
    point(polar(r,angle,y+1.3*sin(u.z*TAU+time)),diam,col*power*lum*sparkle*a*(1.-.61*height*height),0.);
}

// The traveling, unfinished edge of the tree throws loose particles upwards.
void rising() {
    float head = 36.+(time-2.25)*52.4;
    float top = sat((head-36.)/280.);
    float a = ease(2.08,2.64)*(1.-ease(7.20,7.94));
    float w = fract(u.y+time*.84);
    float sector = float(id%6);
    float angle = sector*TAU/6. + time*2.97 - w*2.14 + .079*g.x;
    float rise = sin(3.14159*w);
    float early = 1.-ease(2.81,3.83);
    float r = (10.+(1.-top)*142.)*(.10+.77*w) * (.68+.32*ease(2.1,2.7));
    float noise = (v.z<.8 ? 2.1:6.7)*(.5+u.z);
    float y = mix(head+(1.-.32*top)*(8.-36.*w+16.*rise),
        43.+(head-51.)*.38+57.*w*w,early);
    vec3 p = polar(r,angle,y);
    p += noise*g;
    vec3 col = mix(ivory, pastel(v.w), .31);
    point(p,1.12+1.38*v.x,col*power*a*rise*(1.-.52*top)*(.264+.42*v.y),0.);
}

void crown() {
    float a = ease(7.27,7.94);
    float flash = bell((time-7.99)/.265);
    vec3 center = vec3(0.,328.,0.);
    if(id < 4) {
        float glow = a*(.74+.13*cos(time*2.5)+flash*.23);
        if (id == 0) point(center,43.,ivory*glow*3.4,1.);
        if (id == 1) point(center,180.,vec3(1.,.79,.48)*glow*.74,2.);
        if (id == 2) point(center,32.,ivory*glow*1.21,0.);
        if (id == 3) project(view(center).xy,240.,ivory*flash*.12,0.);
        return;
    }
    int k = id%4;
    float j = float(k);
    float angle = TAU*u.x + time*.71;
    float radius = (k==0?44.:(k==1?35.:(k==2?23.:17.)))*a;
    vec3 p = vec3(radius*cos(angle),radius*sin(angle),0.);
    p.yz = turn(p.yz,1.15+.16*sin(time*.94+j*.90));
    p.xy = turn(p.xy,(k==0?.60:(k==1?-.54:j*1.4))+.18*cos(time*1.28+j*2.));
    p.xz = turn(p.xz,.34*sin(time*1.34+j*2.)-azimuth);
    p += center + (.22+.10*flash)*g;
    vec3 col = k==1 ? mint : (k==0 ? vec3(1.,.76,.36) : ivory);
    float intensity = (.22+.56*v.x+.12*flash)*a;
    point(p,.71+.77*sq(u.w),col*power*intensity,0.);
}

// A shell coming towards the lens produces a burst without moving the camera.
void burst() {
    float t = time-8.016;
    float a = smoothstep(0.,.24,t)*(1.-smoothstep(1.26,3.04,t+.52*u.w));
    float rad = (1.-exp(-2.43*t))*(142.+470.*u.x) + t*24.;
    float theta = TAU*u.y;
    float z = 2.*v.x-1.;
    vec3 p = vec3(cos(theta)*sqrt(1.-z*z),sin(theta)*sqrt(1.-z*z),z)*rad;
    p.y += 313.-t*t*26.;
    float s = .90+1.55*v.w+2.41*pow(u.z,8.);
    vec3 col = mix(pastel(v.z),ivory,.39);
    float shine = (.4+.7*u.w)*twinkle(v.y,1.+v.z*2.);
    point(p,s,col*a*power*shine,0.);
}

void firework() {
    int k = id % 4;
    float j = float(k);
    float age = mod(time-9.72,9.3)-j*.68;
    if (time > 14.2 && time < 19.02) return;
    if (age < .0 || age > 2.53) return;
    vec2 origin = k==0?vec2(-222.,123.):(k==1?vec2(210.,135.):
                      (k==2?vec2(-248.,210.):vec2(307.,201.)));
    origin.x *= min(1.,ratio*.72);
    int ray = id/64+k*800;
    float phi = h(ray+1536)*TAU;
    float z = 2.*h(ray+678)-1.;
    float trail = u.w;
    float d = max(.0,age-.27*trail);
    float radius = (1.-exp(-1.96*d))*(97.+102.*h(ray+112));
    vec2 p = origin + radius*sqrt(1.-z*z)*vec2(cos(phi),sin(phi));
    p += vec2(.52*g.x, .52*g.y-25.*d*d);
    float fade = smoothstep(.0,.085,d)*(1.-smoothstep(.49,2.35,d+v.x*.58));
    vec3 col = mix(pastel(h(ray+971)),ivory,.23);
    float brightness = 1.24*fade*(1.24-trail)*(.74+.28*twinkle(u.z,4.9));
    float diam = .76+1.43*sq(u.x)+.48*(1.-trail);
    // After the film, keep fireworks outside the type area.
    p *= .80+.20*fitScale;
    if (time>18.) {
        float clear = vertical>.5 ? 1.-smoothstep(70.,130.,p.y) : smoothstep(-160.,-45.,p.x);
        brightness *= mix(1.,.015+.82*clear,title);
    }
    project(p,diam,col*brightness*power,0.);
}

void main() {
    gl_Position=vec4(2.,2.,2.,1.);
    gl_PointSize=1.;
    light=vec3(0.);
    shape=0.; spin=0.;
    id = gl_VertexID;
    // Preserve the proportion of the central cloud at every sampling budget.
    if (group==OPENING && id>=2) id = 2+int(float(id-2)/density);
    int seed = id*17+group*567091;
    u = vec4(h(seed),h(seed+1),h(seed+2),h(seed+3));
    v = vec4(h(seed+4),h(seed+5),h(seed+6),h(seed+7));
    g = (vec3(h(seed+8),h(seed+9),h(seed+10))
       + vec3(h(seed+11),h(seed+12),h(seed+13)) + vec3(v.w,v.y,u.z) - 1.5)*2.;
    ratio=size.x/size.y;
    vertical = ratio<1.26 ? 1. : 0.;
    title = heading * ease(13.12,14.85);
    fitScale = min(1.-.305*title*vertical,ratio*1.095);
    fitScale = mix(max(fitScale,.66),fitScale,ease(8.1,8.75));
    shift = 82.*title*(1.-vertical);
    offset = vec2(shift,-vertical*(7.+40.*title));
    power = min(4.5,pow(density,-.90));
    focal=740.*fitScale*zoom;
    azimuth=orbit-.08*time;
    tilt=camera.z+pitch;
    if (group == SKY) sky();
    else if (group == OPENING) opening();
    else if (group == SPIRAL) spiral();
    else if (group == WAVE) wave();
    else if (group == STEM) stem();
    else if (group == BOUGH) bough(false);
    else if (group == TIPS) bough(true);
    else if (group == FROST) frost();
    else if (group == RISING) rising();
    else if (group == CROWN) crown();
    else if (group == BURST) burst();
    else if (group == FIREWORK) firework();
}