in vec2 uv;
out vec4 color;

float hash(vec2 p) {
    vec3 p3 = fract(p.xyx * vec3(.1031,.1030,.0973));
    p3 += dot(p3,p3.yzx + 33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p) {
    vec2 i = floor(p), f=fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
}
float fbm(vec2 p) {
    float n=0., f=.53;
    for(int i=0;i<7;i++) {
        n += f * noise(p);
        f *= .5;
        p = mat2(1.68,1.19,-1.19,1.68)*p + vec2(4.5,7.6);
    }
    return n;
}
void main() {
    vec2 p = (uv-.50)*vec2(2.,1.);
    float y = p.y-.46*p.x-.095;
    vec2 st = vec2(p.x,y*1.75);
    vec2 turbulence = vec2(fbm(4.42*st+1.),fbm(st*4.-5.));
    float folds = fbm(st*vec2(5.,6.)+turbulence*2.);
    float dust = fbm(st*vec2(9.,13.)+folds*3.25);
    float layer = y+.30*(turbulence.x-.52)+.12*(folds-.48);
    float b = exp(-26.*layer*layer) * pow(max(0.,1.7*folds-.20),2.);
    float c = exp(-7.*layer*layer) * dust;
    float veins = exp(-46.*abs(layer+.035+.095*(dust-.51)))*dust;
    float hue = smoothstep(-.4,.68,p.x+.2*sin(p.y*10.));
    vec3 blue = vec3(.038,.064,.150);
    vec3 amber = vec3(.067,.046,.034);
    vec3 tint = mix(amber,blue,hue);
    vec3 field = tint*(.88*b+.31*c+veins*.81)
        + blue*(.35*c+.15*folds*exp(-18.*abs(y+.21)));
    field += vec3(.005,.005,.010)+vec3(.003,.002,.003)*noise(uv*882.);
    color = vec4(field,1.);
}