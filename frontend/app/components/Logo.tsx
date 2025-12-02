type LogoProps = {
    subtitle: string;
};

export default function Logo({ subtitle }: LogoProps) {
    return (
        <div className="text-center mb-8">
            <h1 className="text-6xl font-bold text-white mb-2 tracking-wider">
                prakhar-agent
            </h1>
            <p className="text-gray-400 text-sm tracking-wide mb-4">
                {subtitle}
            </p>
        </div>
    );
}
